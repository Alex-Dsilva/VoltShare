/// Upper-cases a number plate and drops spaces and dashes: "ka 01-ev1234" -> "KA01EV1234".
String normalizeVehicleReg(String s) => s.toUpperCase().replaceAll(RegExp(r'[\s-]'), '');

final _plate = RegExp(r'^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$');
final _bhPlate = RegExp(r'^\d{2}BH\d{4}[A-Z]{1,2}$');

/// Same rule as the server: an ordinary plate or a BH-series plate, after normalising.
bool isVehicleReg(String s) {
  final reg = normalizeVehicleReg(s);
  return _plate.hasMatch(reg) || _bhPlate.hasMatch(reg);
}
