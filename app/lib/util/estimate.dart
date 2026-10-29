import '../api/models.dart';

class ChargeEstimate {
  const ChargeEstimate({required this.kwh, required this.rangeKm, required this.batteryPercent});

  final double kwh;
  final double rangeKm;
  final double batteryPercent;
}

/// What a 15A socket adds in [hours]: the vehicle's socket rate times the hours, capped at the usable battery.
ChargeEstimate chargeEstimate(Vehicle v, double hours) {
  final kwh = v.socket15aMaxKw * hours < v.usableCapacityKwh ? v.socket15aMaxKw * hours : v.usableCapacityKwh;
  return ChargeEstimate(
    kwh: kwh,
    rangeKm: kwh * 1000 / v.avgEfficiencyWhPerKm,
    batteryPercent: kwh / v.usableCapacityKwh * 100,
  );
}

/// The price of a booking in paise, rounded exactly like the server so the preview matches the bill.
int bookingAmountPaise(Listing l, ServiceType service, double hours) {
  if (service == ServiceType.overnight) return l.overnightPaise; // a flat price, whatever the hours
  final charging = service.offersCharging ? l.chargingPaise : 0;
  final parking = service.offersParking ? l.parkingPaise : 0;
  return (hours * (charging + parking)).round();
}
