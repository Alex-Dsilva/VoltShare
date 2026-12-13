import 'package:amppark/range/range_model.dart';
import 'package:amppark/util/geo.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';

Trip _trip(double km, double used, [DriveMode mode = DriveMode.eco]) =>
    Trip(at: DateTime(2026), evModel: 'X', mode: mode, km: km, socUsed: used);

void main() {
  test('with nothing but the rated figure, eco gets a small bonus and a wide band', () {
    final e = estimateRange(ratedRangeKm: 125, mode: DriveMode.eco);
    expect(e.rangeKm(100), closeTo(140, 0.01));
    expect(e.basis, RangeBasis.rated);
    expect(e.uncertainty, closeTo(0.18, 0.001));
  });

  test('the user story: 125 km rated, drove 15 km for 24% in eco, the estimate drops hard', () {
    final e = estimateRange(ratedRangeKm: 125, mode: DriveMode.eco, thisDriveKm: 15, thisDriveSocUsed: 24);
    // The dashboard says 90 km at 76%; this drive alone says 47 km. Mostly trust the drive.
    expect(e.rangeKm(76), inInclusiveRange(50, 60));
    expect(e.basis, RangeBasis.thisDrive);
    expect(e.safeKm(76), lessThan(e.rangeKm(76)));
  });

  test('a long personal history outweighs the rated figure and narrows the band', () {
    final history = [for (var i = 0; i < 10; i++) _trip(30, 48)]; // 0.625 km per 1%
    final e = estimateRange(ratedRangeKm: 125, mode: DriveMode.eco, history: history);
    expect(e.kmPerPercent, closeTo((0.625 * 300 + 1.4 * 10) / 310, 0.001)); // ≈ 0.65
    expect(e.basis, RangeBasis.yourDrives);
    expect(e.uncertainty, lessThan(0.075));
  });

  test('drives in another mode are converted, and count half', () {
    final e = estimateRange(ratedRangeKm: 100, mode: DriveMode.eco, history: [_trip(100, 100, DriveMode.sport)]);
    // sport 1.0 km/% → eco 1.0 / 0.82 * 1.12 ≈ 1.366, weight 50 against the rated 1.12 at weight 10
    expect(e.kmPerPercent, closeTo((1.366 * 50 + 1.12 * 10) / 60, 0.01));
  });

  test('the crowd helps a new driver, but counts a quarter and is capped', () {
    final e = estimateRange(
      ratedRangeKm: 100,
      mode: DriveMode.normal,
      crowd: const CrowdFigure(trips: 500, km: 10000, kmPerPercent: 0.8),
    );
    expect(e.kmPerPercent, closeTo((0.8 * 50 + 1.0 * 10) / 60, 0.001));
    expect(e.basis, RangeBasis.crowd);
  });

  test('short or impossible drives are ignored', () {
    final e = estimateRange(ratedRangeKm: 100, mode: DriveMode.normal, history: [_trip(1, 1), _trip(50, 2)], thisDriveKm: 1, thisDriveSocUsed: 3);
    expect(e.basis, RangeBasis.rated);
    expect(e.kmPerPercent, 1.0);
  });

  test('battery left after a trip, or null when it would run out', () {
    final e = estimateRange(ratedRangeKm: 100, mode: DriveMode.normal);
    expect(e.socAfter(50, 20), closeTo(30, 0.001));
    expect(e.socAfter(10, 20), isNull);
  });

  test('trips survive a round trip through JSON', () {
    final t = _trip(12.5, 9, DriveMode.sport);
    final back = Trip.fromJson(t.toJson());
    expect((back.km, back.socUsed, back.mode, back.evModel), (12.5, 9.0, DriveMode.sport, 'X'));
  });

  group('DistanceMeter', () {
    final t0 = DateTime(2026);
    test('adds real movement and skips jitter, bad fixes and teleports', () {
      final m = DistanceMeter();
      const a = LatLng(12.9716, 77.5946);
      m.add(a, accuracyM: 5, at: t0);
      expect(m.add(const LatLng(12.97161, 77.5946), accuracyM: 5, at: t0.add(const Duration(seconds: 1))), isFalse); // ~1 m jitter
      expect(m.add(const LatLng(12.9806, 77.5946), accuracyM: 80, at: t0.add(const Duration(seconds: 60))), isFalse); // poor fix
      expect(m.add(const LatLng(12.9806, 77.5946), accuracyM: 8, at: t0.add(const Duration(seconds: 60))), isTrue); // 1 km in a minute
      expect(m.metres, closeTo(1000, 10));
      expect(m.add(const LatLng(13.9806, 77.5946), accuracyM: 8, at: t0.add(const Duration(seconds: 61))), isFalse); // 111 km in 1 s
      expect(m.metres, closeTo(1000, 10));
    });
  });
}
