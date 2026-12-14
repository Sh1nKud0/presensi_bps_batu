import assert from 'node:assert/strict';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../src/migrate.js';
import { createAttendance } from '../src/attendance.js';
import { createMobileQueries } from '../src/mobile.js';
import { createReports } from '../src/reports.js';

test('WFH disetujui admin langsung tercatat hadir', async t => {
  const pg = new PGlite();
  await pg.waitReady;
  t.after(() => pg.close());
  // Kamis, 8 Oktober 2026 pukul 07.30 WIB.
  const instant = '2026-10-08T00:30:00Z';
  const database = {
    async query(sql, values) {
      if (sql.startsWith('WITH clock AS')) return { rows: [{ instant: new Date(instant), day: '2026-10-08' }] };
      return values === undefined ? (await pg.exec(sql)).at(-1) ?? { rows: [] } : pg.query(sql, values);
    },
    async connect() { return { query: database.query, release() {} }; },
  };
  await migrate(database);
  async function account(name, role) {
    const { id } = (await database.query('INSERT INTO presensi.users(email, password_hash) VALUES ($1, $2) RETURNING id', [`${name}@example.com`, 'x'])).rows[0];
    await database.query('INSERT INTO presensi.profiles(id, nama_lengkap, role) VALUES ($1, $2, $3)', [id, name, role]);
    return { id, role };
  }
  const admin = await account('admin', 'admin');
  const user = await account('peserta', 'peserta');
  const attendance = createAttendance(database);
  const izin = { tanggal_mulai: '2026-10-08', tanggal_selesai: '2026-10-08', jenis: 'izin', keterangan: 'Keperluan' };

  await assert.rejects(attendance.submit(user, 'wfh', { tanggal: '2026-10-09', keterangan: 'Besok' }), { status: 400 });
  const rejected = (await attendance.submit(user, 'wfh', { keterangan: 'Pertama' })).request;
  await assert.rejects(attendance.submit(user, 'wfh', { keterangan: 'Ganda' }), { status: 409 });
  await assert.rejects(attendance.submit(user, 'izin', izin), { status: 409 });
  await attendance.decide(admin, 'wfh', rejected.id, { setujui: false, alasan_penolakan: 'Belum perlu' });
  assert.equal((await attendance.today(user)).can_check_in, true);

  const request = (await attendance.submit(user, 'wfh', { keterangan: 'Kerja dari rumah' })).request;
  await assert.rejects(attendance.decide(user, 'wfh', request.id, { setujui: true }), { status: 403 });
  await attendance.decide(admin, 'wfh', request.id, { setujui: true });

  const today = await attendance.today(user);
  assert.equal(today.attendance.mode, 'wfh');
  assert.equal(today.attendance.status, 'hadir');
  assert.equal(today.block_reason, 'Anda tercatat hadir WFH hari ini.');
  assert.equal((await createMobileQueries(database).statistics(user)).hadir, 1);
  const report = await createReports(database).load(admin, { month: 10, year: 2026 });
  assert.equal(report.participants[0].counts.wfh, 1);
  assert.equal(report.participants[0].counts.hadir, 1);

  const notices = (await database.query("SELECT recipient_id, status FROM presensi.notifications WHERE jenis = 'wfh' AND request_id = $1", [request.id])).rows;
  assert.deepEqual(notices.map(row => [row.recipient_id, row.status]).sort(), [[admin.id, 'menunggu'], [user.id, 'disetujui']].sort());
});
