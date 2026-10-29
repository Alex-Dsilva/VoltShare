import 'package:flutter/material.dart';

import '../api/models.dart';

IconData serviceIcon(ServiceType service) => switch (service) {
      ServiceType.charging => Icons.power,
      ServiceType.parking => Icons.local_parking,
      ServiceType.both => Icons.ev_station,
      ServiceType.overnight => Icons.bedtime,
    };

/// A scooter, rickshaw, car or truck from the server's category names ("2W Scooter / Bike", ...).
IconData vehicleIcon(String category) {
  if (category.startsWith('2W')) return Icons.two_wheeler;
  if (category.startsWith('3W')) return Icons.electric_rickshaw;
  if (category.startsWith('4W')) return Icons.directions_car;
  if (category.contains('LCV')) return Icons.local_shipping;
  return Icons.electric_car;
}
