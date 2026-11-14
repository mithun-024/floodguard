-- Demonstration data (flagged is_demo = true; shown as such in the UI).
insert into public.historical_floods (name, lat, lng, severity, year, source, is_demo) values
  ('Silk Board Junction', 12.9176, 77.6233, 'critical', 2022, 'Demonstration dataset (approximate locations compiled from press coverage; not an official record)', true),
  ('Hebbal Flyover', 13.0358, 77.597, 'high', 2023, 'Demonstration dataset (approximate locations compiled from press coverage; not an official record)', true),
  ('KR Circle Underpass', 12.9762, 77.587, 'high', 2022, 'Demonstration dataset (approximate locations compiled from press coverage; not an official record)', true),
  ('Bellandur', 12.927, 77.673, 'critical', 2022, 'Demonstration dataset (approximate locations compiled from press coverage; not an official record)', true),
  ('Manyata Tech Park', 13.0451, 77.62, 'high', 2022, 'Demonstration dataset (approximate locations compiled from press coverage; not an official record)', true),
  ('Mahadevapura', 12.991, 77.697, 'high', 2022, 'Demonstration dataset (approximate locations compiled from press coverage; not an official record)', true),
  ('Nayandahalli Junction', 12.9425, 77.5305, 'high', 2024, 'Demonstration dataset (approximate locations compiled from press coverage; not an official record)', true),
  ('Yelahanka', 13.1007, 77.5963, 'moderate', 2022, 'Demonstration dataset (approximate locations compiled from press coverage; not an official record)', true),
  ('Agara Lake Road', 12.9232, 77.6475, 'high', 2023, 'Demonstration dataset (approximate locations compiled from press coverage; not an official record)', true),
  ('Kodigehalli Gate', 13.06, 77.587, 'moderate', 2024, 'Demonstration dataset (approximate locations compiled from press coverage; not an official record)', true),
  ('Marathahalli Bridge', 12.9569, 77.7011, 'moderate', 2022, 'Demonstration dataset (approximate locations compiled from press coverage; not an official record)', true),
  ('Okalipuram Underpass', 12.98, 77.5712, 'moderate', 2023, 'Demonstration dataset (approximate locations compiled from press coverage; not an official record)', true),
  ('KR Puram', 13.005, 77.6955, 'moderate', 2023, 'Demonstration dataset (approximate locations compiled from press coverage; not an official record)', true),
  ('Hennur Junction', 13.035, 77.64, 'low', 2025, 'Demonstration dataset (approximate locations compiled from press coverage; not an official record)', true),
  ('Koramangala 5th Block', 12.9352, 77.6245, 'moderate', 2022, 'Demonstration dataset (approximate locations compiled from press coverage; not an official record)', true);

insert into public.reports (category, severity, description, lat, lng, location_label, status, is_demo, reported_at, expires_at) values
  ('Flooded underpass', 'high', 'Underpass holding knee-deep water; two-wheelers turning back.', 12.9763, 77.5872, 'KR Circle underpass', 'verified', true, now() - interval '12 minutes', null),
  ('Waterlogged road', 'critical', 'Water across the carriageway on the flyover approach.', 12.9172, 77.6226, 'Silk Board Junction', 'verified', true, now() - interval '25 minutes', null),
  ('Overflowing drain', 'moderate', 'Stormwater drain overflowing onto the service road.', 13.0352, 77.5975, 'Hebbal flyover service road', 'pending', true, now() - interval '40 minutes', null),
  ('Lake or canal overflow', 'high', 'Lake outflow spilling across the road shoulder.', 12.9248, 77.6735, 'Bellandur, Outer Ring Road', 'verified', true, now() - interval '55 minutes', null),
  ('Waterlogged road', 'moderate', 'Standing water at the gate, traffic slowing.', 13.0446, 77.6194, 'Manyata Tech Park gate', 'pending', true, now() - interval '90 minutes', null),
  ('Waterlogged road', 'low', 'Shallow water near the bridge approach.', 12.9562, 77.7002, 'Marathahalli bridge', 'pending', true, now() - interval '150 minutes', null),
  ('Flooded underpass', 'critical', 'Underpass impassable for cars.', 12.9421, 77.5298, 'Nayandahalli junction', 'verified', true, now() - interval '210 minutes', null),
  ('Waterlogged road', 'moderate', 'Water pooling along the main road.', 13.0997, 77.5955, 'Yelahanka main road', 'pending', true, now() - interval '320 minutes', null),
  ('Overflowing drain', 'low', 'Minor overflow at the crossing.', 12.935, 77.6241, 'Koramangala 5th Block', 'verified', true, now() - interval '600 minutes', null),
  ('Waterlogged road', 'high', 'Road under water at the lake edge.', 12.9229, 77.6471, 'Agara Lake Road', 'resolved', true, now() - interval '1500 minutes', null),
  ('Waterlogged road', 'moderate', 'Water cleared after drain unblocked.', 13.0602, 77.5866, 'Kodigehalli gate', 'resolved', true, now() - interval '2900 minutes', null),
  ('Water entering buildings', 'high', 'Duplicate of an earlier report at the same address.', 12.9905, 77.6965, 'Mahadevapura', 'rejected', true, now() - interval '4300 minutes', null),
  ('Waterlogged road', 'low', 'Receded within the hour.', 13.0047, 77.6951, 'KR Puram', 'resolved', true, now() - interval '7000 minutes', null),
  ('Flooded underpass', 'moderate', 'Pumped out by civic crew.', 12.9798, 77.5712, 'Okalipuram underpass', 'resolved', true, now() - interval '9000 minutes', null);
