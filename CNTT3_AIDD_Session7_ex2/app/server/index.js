import {createServer} from 'node:http';
import {db} from './db.js';

const send = (response, status, body) => {
  response.writeHead(status, {'content-type': 'application/json; charset=utf-8'});
  response.end(JSON.stringify(body));
};

const readJson = async (request) => {
  let raw = '';
  for await (const chunk of request) raw += chunk;
  return JSON.parse(raw);
};

const BOOKING_SELECT = `
  SELECT b.id, b.room_id AS roomId, r.name AS roomName, b.owner, b.title,
         b.date, b.start_time AS startTime, b.end_time AS endTime
  FROM bookings b
  JOIN rooms r ON r.id = b.room_id
`;

const findBookingClash = ({roomId, date, startTime, endTime, excludeId = null}) => {
  const params = [roomId, date, endTime, startTime];
  const excludeClause = excludeId === null ? '' : ' AND id != ?';
  if (excludeId !== null) params.push(excludeId);
  return db
    .prepare(
      `SELECT id FROM bookings WHERE room_id = ? AND date = ? AND cancelled_at IS NULL AND start_time < ? AND end_time > ?${excludeClause}`,
    )
    .get(...params);
};

const replaceBooking = (id, {roomId, owner, title, date, startTime, endTime}) => {
  let newId;
  db.exec('BEGIN');
  try {
    const updated = db
      .prepare('UPDATE bookings SET cancelled_at = ? WHERE id = ? AND cancelled_at IS NULL')
      .run(new Date().toISOString(), id);
    if (updated.changes === 0) {
      db.exec('ROLLBACK');
      return null;
    }
    const inserted = db
      .prepare('INSERT INTO bookings (room_id, owner, title, date, start_time, end_time) VALUES (?, ?, ?, ?, ?, ?)')
      .run(roomId, owner, title, date, startTime, endTime);
    newId = Number(inserted.lastInsertRowid);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return db.prepare(`${BOOKING_SELECT} WHERE b.id = ?`).get(newId);
};

createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (request.method === 'GET' && url.pathname === '/api/rooms') {
    return send(response, 200, db.prepare('SELECT * FROM rooms').all());
  }
  if (request.method === 'GET' && url.pathname === '/api/bookings') {
    const owner = url.searchParams.get('owner');
    const baseQuery = `${BOOKING_SELECT} WHERE b.cancelled_at IS NULL`;
    const rows = owner
      ? db.prepare(`${baseQuery} AND b.owner = ? ORDER BY b.date ASC, b.start_time ASC`).all(owner)
      : db.prepare(`${baseQuery} ORDER BY b.date ASC, b.start_time ASC`).all();
    return send(response, 200, rows);
  }
  if (request.method === 'POST' && url.pathname === '/api/bookings') {
    let body;
    try {
      body = await readJson(request);
    } catch {
      return send(response, 400, {error: 'Thông tin chưa hợp lệ'});
    }
    const {roomId, owner, title, date, startTime, endTime} = body || {};
    if (!roomId || !owner || !title || !date || !startTime || !endTime || endTime <= startTime) {
      return send(response, 400, {error: 'Thông tin chưa hợp lệ'});
    }
    const clash = findBookingClash({roomId, date, startTime, endTime});
    if (clash) return send(response, 409, {error: 'Phòng đã có người đặt trong giờ này'});
    db.prepare('INSERT INTO bookings (room_id, owner, title, date, start_time, end_time) VALUES (?, ?, ?, ?, ?, ?)').run(
      roomId, owner, title, date, startTime, endTime,
    );
    return send(response, 201, {ok: true});
  }
  const cancelMatch = url.pathname.match(/^\/api\/bookings\/(\d+)\/cancel$/);
  if (request.method === 'PATCH' && cancelMatch) {
    const id = Number(cancelMatch[1]);
    const result = db
      .prepare('UPDATE bookings SET cancelled_at = ? WHERE id = ? AND cancelled_at IS NULL')
      .run(new Date().toISOString(), id);
    if (result.changes === 0) {
      return send(response, 404, {error: 'Không tìm thấy'});
    }
    return send(response, 200, {ok: true});
  }
  const moveMatch = url.pathname.match(/^\/api\/bookings\/(\d+)\/move$/);
  if (request.method === 'PATCH' && moveMatch) {
    const id = Number(moveMatch[1]);
    let body;
    try {
      body = await readJson(request);
    } catch {
      return send(response, 400, {error: 'Thông tin chưa hợp lệ'});
    }
    const roomId = Number(body?.roomId);
    const target = db.prepare('SELECT id FROM rooms WHERE id = ?').get(roomId);
    if (!target) return send(response, 400, {error: 'Phòng không tồn tại'});
    const existing = db
      .prepare('SELECT id, room_id, owner, title, date, start_time, end_time FROM bookings WHERE id = ? AND cancelled_at IS NULL')
      .get(id);
    if (!existing) return send(response, 404, {error: 'Không tìm thấy'});
    if (existing.room_id === roomId) return send(response, 400, {error: 'Lịch đang ở phòng này'});
    const clash = findBookingClash({
      roomId,
      date: existing.date,
      startTime: existing.start_time,
      endTime: existing.end_time,
      excludeId: id,
    });
    if (clash) return send(response, 409, {error: 'Phòng mới đã có người đặt trong giờ này'});
    const booking = replaceBooking(id, {
      roomId,
      owner: existing.owner,
      title: existing.title,
      date: existing.date,
      startTime: existing.start_time,
      endTime: existing.end_time,
    });
    if (!booking) return send(response, 404, {error: 'Không tìm thấy'});
    return send(response, 200, {ok: true, booking});
  }
  const rescheduleMatch = url.pathname.match(/^\/api\/bookings\/(\d+)\/reschedule$/);
  if (request.method === 'PATCH' && rescheduleMatch) {
    const id = Number(rescheduleMatch[1]);
    let body;
    try {
      body = await readJson(request);
    } catch {
      return send(response, 400, {error: 'Thông tin chưa hợp lệ'});
    }
    const {startTime, endTime} = body || {};
    if (!startTime || !endTime || endTime <= startTime) {
      return send(response, 400, {error: 'Thông tin chưa hợp lệ'});
    }
    const existing = db
      .prepare('SELECT id, room_id, owner, title, date FROM bookings WHERE id = ? AND cancelled_at IS NULL')
      .get(id);
    if (!existing) {
      return send(response, 404, {error: 'Không tìm thấy'});
    }
    const clash = findBookingClash({
      roomId: existing.room_id,
      date: existing.date,
      startTime,
      endTime,
      excludeId: id,
    });
    if (clash) {
      return send(response, 409, {error: 'Phòng đã có người đặt trong giờ này'});
    }
    const booking = replaceBooking(id, {
      roomId: existing.room_id,
      owner: existing.owner,
      title: existing.title,
      date: existing.date,
      startTime,
      endTime,
    });
    if (!booking) {
      return send(response, 404, {error: 'Không tìm thấy'});
    }
    return send(response, 200, {ok: true, booking});
  }
  return send(response, 404, {error: 'Không tìm thấy'});
}).listen(5191, () => console.log('API: http://localhost:5191'));
