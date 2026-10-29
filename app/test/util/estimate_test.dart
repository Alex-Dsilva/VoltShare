import 'package:amppark/api/models.dart';
import 'package:amppark/util/estimate.dart';
import 'package:flutter_test/flutter_test.dart';

import '../support/fakes.dart';

final _ola = Vehicle.fromJson(olaJson);

Listing _listing({int charging = 4000, int parking = 2000, String services = 'PARKING_AND_CHARGING'}) =>
    Listing.fromJson(listingJson('l1', 'T', charging: charging, parking: parking, services: services));

void main() {
  group('chargeEstimate', () {
    test('2 hours on the Ola S1 Pro adds 2 kWh', () {
      final e = chargeEstimate(_ola, 2);
      expect(e.kwh, 2.0);
      expect(e.rangeKm, 62.5);
      expect(e.batteryPercent, closeTo(52.63, 0.01));
    });

    test('is capped at the usable battery', () {
      final e = chargeEstimate(_ola, 6);
      expect(e.kwh, 3.8);
      expect(e.batteryPercent, 100);
      expect(e.rangeKm, closeTo(118.75, 0.001));
    });
  });

  group('bookingAmountPaise', () {
    test('an overnight pass is the flat price whatever the hours', () {
      final l = Listing.fromJson(listingJson('l1', 'T', overnight: 25000));
      for (final h in [8.0, 10.0, 12.0]) {
        expect(bookingAmountPaise(l, ServiceType.overnight, h), 25000, reason: '$h h');
      }
    });

    test('adds the selected services for the hours, rounded to whole paise', () {
      expect(bookingAmountPaise(_listing(), ServiceType.both, 1), 6000);
      expect(bookingAmountPaise(_listing(), ServiceType.both, 1.5), 9000);
      expect(bookingAmountPaise(_listing(), ServiceType.charging, 1), 4000);
      expect(bookingAmountPaise(_listing(), ServiceType.parking, 1), 2000);
    });

    test('rounds half a paisa up like the server', () {
      expect(bookingAmountPaise(_listing(charging: 3333, services: 'CHARGING_ONLY'), ServiceType.charging, 0.5), 1667);
    });
  });
}
