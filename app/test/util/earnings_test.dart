import 'package:amppark/api/models.dart';
import 'package:amppark/util/earnings.dart';
import 'package:flutter_test/flutter_test.dart';

HostBooking _b(String status, int paise, {DateTime? paidAt}) => HostBooking.fromJson({
      'id': 'b$paise$status',
      'listing_id': 'l1',
      'listing_title': 'T',
      'start_at': '2026-10-30T04:30:00.000Z',
      'end_at': '2026-10-30T05:30:00.000Z',
      'service_selected': 'PARKING_ONLY',
      'vehicle_reg': 'KA01EV1234',
      'amount_paise': paise,
      'status': status,
      'paid_confirmed_at': paidAt?.toUtc().toIso8601String(),
    });

final _now = DateTime(2026, 10, 30, 15, 0); // local

void main() {
  test('only payments confirmed on the local date count as received today', () {
    final e = earnings([
      _b('CONFIRMED', 6000, paidAt: DateTime(2026, 10, 30, 9, 0)),
      _b('COMPLETED', 4000, paidAt: DateTime(2026, 10, 30, 0, 1)),
      _b('COMPLETED', 9000, paidAt: DateTime(2026, 10, 29, 23, 59)), // yesterday, local time
    ], _now);
    expect(e.confirmedToday, 10000);
    expect(e.awaiting, 0);
  });

  test('live bookings nobody has confirmed are awaiting payment', () {
    final e = earnings([
      _b('CONFIRMED', 6000),
      _b('CHECKED_IN', 2000),
      _b('COMPLETED', 1500),
    ], _now);
    expect(e.awaiting, 9500);
    expect(e.confirmedToday, 0);
  });

  test('cancelled and no-show bookings count toward neither', () {
    final e = earnings([
      _b('CANCELLED', 6000),
      _b('NO_SHOW', 4000),
      _b('CANCELLED', 3000, paidAt: DateTime(2026, 10, 30, 9, 0)),
    ], _now);
    expect(e.confirmedToday, 0);
    expect(e.awaiting, 0);
  });

  test('amounts add as whole paise', () {
    final e = earnings([_b('CONFIRMED', 1667), _b('CONFIRMED', 1667)], _now);
    expect(e.awaiting, 3334);
  });

  test('no bookings means zero', () {
    final e = earnings(const [], _now);
    expect((e.confirmedToday, e.awaiting), (0, 0));
  });
}
