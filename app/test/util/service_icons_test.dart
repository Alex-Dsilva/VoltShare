import 'package:amppark/api/models.dart';
import 'package:amppark/util/service_icons.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('every service has its own icon', () {
    final icons = {for (final s in ServiceType.values) serviceIcon(s)};
    expect(icons, hasLength(ServiceType.values.length));
  });

  test('vehicles get a scooter, rickshaw, car or truck from the server\'s category names', () {
    expect(vehicleIcon('2W Scooter / Bike'), Icons.two_wheeler);
    expect(vehicleIcon('3W Auto / Cargo'), Icons.electric_rickshaw);
    expect(vehicleIcon('4W Passenger Car'), Icons.directions_car);
    expect(vehicleIcon('Light Commercial Vehicle (LCV)'), Icons.local_shipping);
  });

  test('an unknown category gets the generic EV icon', () {
    expect(vehicleIcon('Hovercraft'), Icons.electric_car);
  });
}
