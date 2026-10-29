import '../strings.dart';

/// Upper-cases a number plate and drops spaces and dashes: "ka 01-ev1234" -> "KA01EV1234".
String normalizeVehicleReg(String s) => s.toUpperCase().replaceAll(RegExp(r'[\s-]'), '');

final _plate = RegExp(r'^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$');
final _bhPlate = RegExp(r'^\d{2}BH\d{4}[A-Z]{1,2}$');

/// Same rule as the server: an ordinary plate or a BH-series plate, after normalising.
bool isVehicleReg(String s) {
  final reg = normalizeVehicleReg(s);
  return _plate.hasMatch(reg) || _bhPlate.hasMatch(reg);
}

/// Price limits per hour, in paise, inclusive. The server enforces the same ones.
String? chargingPriceError(int paise) => paise < 2000 || paise > 12000 ? Strings.chargingLimit : null;

String? parkingPriceError(int paise) => paise < 1000 || paise > 8000 ? Strings.parkingLimit : null;

/// The overnight pass is a flat ₹150-₹300 a night, in paise, inclusive.
String? overnightPriceError(int paise) => paise < 15000 || paise > 30000 ? Strings.overnightLimit : null;

final _upi = RegExp(r'^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$');
final _phone = RegExp(r'^\d{10}$');

bool isUpiId(String s) => _upi.hasMatch(s);

bool isPhone(String s) => _phone.hasMatch(s);
