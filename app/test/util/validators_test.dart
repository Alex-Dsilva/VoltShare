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
}
