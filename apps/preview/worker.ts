import { PGlite } from '@electric-sql/pglite';
import { worker } from '@electric-sql/pglite/worker';
import { get, set } from 'idb-keyval';
worker({
  async init(options) {
    const { dataDir, meta } = options;
    const loaded = await get(dataDir);
    const loadDataDir = loaded
      ? undefined
      : await fetch(meta.base + 'friday.tar.gz').then((r) => {
          if (!r.ok) throw Error('Preview archive unavailable');
          return r.blob();
        });
    const pg = await PGlite.create({ dataDir, loadDataDir });
    if (!loaded) {
      // Keep the demo calendar aligned with the visitor's week, including Friday start times.
      await pg.exec(`do $$
   declare delta interval; featured uuid; live_session uuid;
   begin
    select date_trunc('week',now()) - date_trunc('week',max(created_at)) into delta from assets;
    update events set starts_at=starts_at+delta, ends_at=ends_at+delta, registration_closes_at=registration_closes_at+delta;
    update registrations set created_at=created_at+delta,checked_in_at=checked_in_at+delta;
    update checkins set created_at=created_at+delta;
    update email_logs set created_at=created_at+delta;
    update stream_sessions set started_at=started_at+delta, ended_at=ended_at+delta;
    select id into featured from events where visibility='published' and ends_at>now() and cancelled_at is null order by starts_at limit 1;
    insert into stream_sessions(event_id,stream_key,started_at,recording_status)
     select featured,stream_key,now()-interval '12 minutes','recording' from event_streams where event_id=featured returning id into live_session;
    update event_streams set state='live',ingest_online=true,current_session_id=live_session,live_started_at=now()-interval '12 minutes',ingest_online_at=now()-interval '15 minutes' where event_id=featured;
    update events set mode='hybrid' where id=featured;
    with arrivals as (
     update registrations set checked_in_at=now()-random()*interval '20 minutes', checked_in_by='Door crew',check_in_method='qr'
     where id in (select id from registrations where event_id=featured and status='registered' and attendance_mode='in-person' limit 24)
     returning id,checked_in_at)
    insert into checkins(registration_id,event_id,action,method,actor_name,created_at)
     select id,featured,'check-in','qr','Door crew',checked_in_at from arrivals;
    update site_settings set value=jsonb_set(value,'{announcement,text}','"The seminar is live. Join the room or watch the preview here."') where key='general';
   end $$;`);
      await pg.syncToFs();
      await set(dataDir, true);
    }
    // IDBFS walks every database file on a sync. Batch reads, but wait for a full
    // serialized flush after each UI mutation, even when another tab owns the worker.
    const sync = pg.syncToFs.bind(pg);
    let pending = Promise.resolve();
    const persist = () => (pending = pending.catch(() => {}).then(sync));
    const channel = new BroadcastChannel(dataDir + '-flush');
    channel.onmessage = async ({ data }) => {
      try {
        await persist();
        channel.postMessage({ id: data });
      } catch (error) {
        channel.postMessage({ id: data, error: String(error) });
      }
    };
    let timer;
    pg.syncToFs = async () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        void persist();
      }, 5000);
    };
    return pg;
  },
});
