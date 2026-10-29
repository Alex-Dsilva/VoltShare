import 'package:amppark/util/validators.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('normalizeVehicleReg upper-cases and drops spaces and dashes', () {
    expect(normalizeVehicleReg('ka 01-ev1234'), 'KA01EV1234');
  });

  test('isVehicleReg accepts normal and BH-series plates', () {
    expect(isVehicleReg('ka 01-ev1234'), isTrue);
    expect(isVehicleReg('KA011234'), isTrue);
    expect(isVehicleReg('22BH1234AA'), isTrue);
  });

  test('isVehicleReg rejects things that are not plates', () {
    for (final bad in ['HELLO', '', '1234', 'KA01EV12', 'KA01EV12345', 'ABCDEFGH']) {
      expect(isVehicleReg(bad), isFalse, reason: bad);
    }
  });

  test('charging price limits are ₹20 to ₹120 per hour, inclusive', () {
    for (final bad in [1999, 12001, 0, -5]) {
      expect(chargingPriceError(bad), isNotNull, reason: '$bad');
    }
    for (final ok in [2000, 4000, 12000]) {
      expect(chargingPriceError(ok), isNull, reason: '$ok');
    }
  });

  test('parking price limits are ₹10 to ₹80 per hour, inclusive', () {
    for (final bad in [999, 8001, 0]) {
      expect(parkingPriceError(bad), isNotNull, reason: '$bad');
    }
    for (final ok in [1000, 2000, 8000]) {
      expect(parkingPriceError(ok), isNull, reason: '$ok');
    }
  });

  test('isUpiId matches the server rule', () {
    expect(isUpiId('shop@okaxis'), isTrue);
    expect(isUpiId('first.last-1_x@ybl'), isTrue);
    for (final bad in ['shop', 'a@b', 'sp ace@upi', '@okaxis', 'shop@', 'shop@ok1']) {
      expect(isUpiId(bad), isFalse, reason: bad);
    }
  });

  test('isPhone wants exactly ten digits', () {
    expect(isPhone('9876543210'), isTrue);
    for (final bad in ['12345', '98765432101', '98765 43210', 'abcdefghij', '']) {
      expect(isPhone(bad), isFalse, reason: bad);
    }
  });

  test('overnight pass limits are ₹150 to ₹300 a night, inclusive', () {
    for (final bad in [14999, 30001, 0]) {
      expect(overnightPriceError(bad), isNotNull, reason: '$bad');
    }
    for (final ok in [15000, 25000, 30000]) {
      expect(overnightPriceError(ok), isNull, reason: '$ok');
    }
  });
}
