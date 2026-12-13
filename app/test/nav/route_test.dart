import 'package:amppark/nav/route.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';

// A 2 km L-shaped drive: 1 km north, turn right, 1 km east (about 0.009° per km near Bengaluru).
Map<String, dynamic> _osrm() => {
      'code': 'Ok',
      'routes': [
        {
          'duration': 240.0,
          'geometry': {
            'coordinates': [
              [77.5900, 12.9700],
              [77.5900, 12.9745],
              [77.5900, 12.9790],
              [77.5946, 12.9790],
              [77.5992, 12.9790],
            ],
          },
          'legs': [
            {
              'steps': [
                {'name': 'Hosur Road', 'maneuver': {'type': 'depart', 'location': [77.5900, 12.9700]}},
                {'name': 'MG Road', 'maneuver': {'type': 'turn', 'modifier': 'right', 'location': [77.5900, 12.9790]}},
                {'name': '', 'maneuver': {'type': 'arrive', 'location': [77.5992, 12.9790]}},
              ],
            },
          ],
        },
      ],
    };

void main() {
  final route = NavRoute.fromOsrm(_osrm());

  test('parses the line, the turns and where each turn sits on the line', () {
    expect(route.line, hasLength(5));
    expect(route.steps.map((s) => s.lineIndex), [0, 2, 4]);
    expect(route.distanceM, closeTo(2000, 30));
  });

  test('a failed answer is an error, not an empty route', () {
    expect(() => NavRoute.fromOsrm({'code': 'NoRoute', 'routes': []}), throwsFormatException);
  });

  test('progress: half-way up the first road, the next turn is the right turn 500 m ahead', () {
    final p = progressOn(route, const LatLng(12.9745, 77.59002));
    expect(p.offRouteM, lessThan(5));
    expect(p.nextStep, 1);
    expect(metresToStep(route, p, 1), closeTo(500, 15));
  });

  test('progress: after the turn, the next step is arrival; far away is off route', () {
    final p = progressOn(route, const LatLng(12.9790, 77.5946), fromIndex: 2);
    expect(p.nextStep, 2);
    expect(progressOn(route, const LatLng(12.9600, 77.5800)).offRouteM, greaterThan(1000));
  });

  test('instructions read naturally', () {
    expect(instruction(route.steps[1]), 'Turn right onto MG Road');
    expect(instruction(route.steps[2]), 'You have arrived');
    expect(instruction(const NavStep(at: LatLng(0, 0), type: 'roundabout', exit: 2, road: 'Ring Road')), 'At the roundabout, take the 2nd exit onto Ring Road');
    expect(instruction(const NavStep(at: LatLng(0, 0), type: 'fork', modifier: 'slight left')), 'Keep left');
    expect(instruction(const NavStep(at: LatLng(0, 0), type: 'continue', modifier: 'uturn')), 'Make a U-turn');
  });

  test('distances are rounded the way a voice says them', () {
    expect(distanceText(287), '300 m');
    expect(distanceText(43), '40 m');
    expect(distanceText(1234), '1.2 km');
    expect(distanceText(15400), '15 km');
  });
}
