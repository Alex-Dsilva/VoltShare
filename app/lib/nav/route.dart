import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:latlong2/latlong.dart';

import '../util/geo.dart';

/// One turn: where it is, what to do there, and the road it leads onto.
class NavStep {
  const NavStep({required this.at, required this.type, this.modifier, this.road = '', this.exit, this.lineIndex = 0});

  final LatLng at;

  /// OSRM maneuver type: depart, turn, new name, continue, merge, on ramp, off ramp, fork, end of road, roundabout, rotary, arrive...
  final String type;

  /// left, right, slight left, sharp right, straight, uturn...
  final String? modifier;
  final String road;
  final int? exit;

  /// The index on the route line nearest to this turn.
  final int lineIndex;

  NavStep withIndex(int i) => NavStep(at: at, type: type, modifier: modifier, road: road, exit: exit, lineIndex: i);
}

class NavRoute {
  NavRoute({required this.line, required List<NavStep> steps, required this.durationS}) : cumulativeM = _cumulative(line) {
    // Each step's place on the line, searched forward so a road that loops back does not confuse it.
    var from = 0;
    this.steps = [
      for (final s in steps) s.withIndex(from = _nearestIndex(line, s.at, from)),
    ];
  }

  final List<LatLng> line;
  late final List<NavStep> steps;
  final double durationS;

  /// Distance from the start to each point of [line].
  final List<double> cumulativeM;

  double get distanceM => cumulativeM.last;

  static List<double> _cumulative(List<LatLng> line) {
    final out = <double>[0];
    for (var i = 1; i < line.length; i++) {
      out.add(out.last + metresBetween(line[i - 1], line[i]));
    }
    return out;
  }

  static int _nearestIndex(List<LatLng> line, LatLng p, int from) {
    var best = from, bestD = double.infinity;
    for (var i = from; i < line.length; i++) {
      final d = metresBetween(line[i], p);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  /// Parses OSRM's /route/v1 answer (geometries=geojson, steps=true).
  factory NavRoute.fromOsrm(Map<String, dynamic> json) {
    final routes = json['routes'] as List?;
    if (json['code'] != 'Ok' || routes == null || routes.isEmpty) throw const FormatException('no route');
    final r = routes.first as Map<String, dynamic>;
    LatLng pt(List c) => LatLng((c[1] as num).toDouble(), (c[0] as num).toDouble());
    final line = [for (final c in (r['geometry'] as Map)['coordinates'] as List) pt(c as List)];
    final steps = <NavStep>[
      for (final leg in r['legs'] as List)
        for (final s in (leg as Map)['steps'] as List)
          NavStep(
            at: pt(((s as Map)['maneuver'] as Map)['location'] as List),
            type: (s['maneuver'] as Map)['type'] as String,
            modifier: (s['maneuver'] as Map)['modifier'] as String?,
            exit: (s['maneuver'] as Map)['exit'] as int?,
            road: (s['name'] as String?) ?? '',
          ),
    ];
    return NavRoute(line: line, steps: steps, durationS: (r['duration'] as num).toDouble());
  }
}

// shortcut: OSRM's public demo server has no SLA and asks for light use; self-host OSRM (or a paid router) before launch.
const osrmBase = 'https://router.project-osrm.org';

Future<NavRoute> fetchRoute(http.Client client, LatLng from, LatLng to, {String base = osrmBase}) async {
  final uri = Uri.parse('$base/route/v1/driving/${from.longitude},${from.latitude};${to.longitude},${to.latitude}'
      '?overview=full&geometries=geojson&steps=true');
  final res = await client.get(uri).timeout(const Duration(seconds: 15));
  if (res.statusCode != 200) throw http.ClientException('route ${res.statusCode}', uri);
  return NavRoute.fromOsrm(jsonDecode(res.body) as Map<String, dynamic>);
}

/// Where the driver is on the route right now.
class NavProgress {
  const NavProgress({required this.index, required this.offRouteM, required this.travelledM, required this.nextStep});

  /// The line segment the driver is on (index of its start point).
  final int index;
  final double offRouteM;
  final double travelledM;

  /// Index into [NavRoute.steps] of the next turn, or null after the last one.
  final int? nextStep;
}

/// Snaps [p] to the route, looking only a little behind [fromIndex] so the arrow never jumps back to an earlier pass.
NavProgress progressOn(NavRoute route, LatLng p, {int fromIndex = 0}) {
  final line = route.line;
  var bestI = 0, bestD = double.infinity, bestT = 0.0;
  final start = fromIndex - 3 < 0 ? 0 : fromIndex - 3;
  for (var i = start; i < line.length - 1; i++) {
    final pr = projectOnSegment(p, line[i], line[i + 1]);
    if (pr.metres < bestD - 0.01) {
      bestD = pr.metres;
      bestI = i;
      bestT = pr.t;
    }
  }
  if (line.length == 1) bestD = metresBetween(p, line.first);
  final travelled = line.length == 1 ? 0.0 : route.cumulativeM[bestI] + (route.cumulativeM[bestI + 1] - route.cumulativeM[bestI]) * bestT;
  int? next;
  for (var s = 0; s < route.steps.length; s++) {
    if (route.cumulativeM[route.steps[s].lineIndex] > travelled + 1) {
      next = s;
      break;
    }
  }
  return NavProgress(index: bestI, offRouteM: bestD, travelledM: travelled, nextStep: next);
}

/// Metres from where the driver is to step [step].
double metresToStep(NavRoute route, NavProgress p, int step) => route.cumulativeM[route.steps[step].lineIndex] - p.travelledM;

String _onto(NavStep s) => s.road.isEmpty ? '' : ' onto ${s.road}';

/// "Turn left onto MG Road", "At the roundabout, take the 2nd exit", "You have arrived".
String instruction(NavStep s) {
  final m = s.modifier ?? 'straight';
  return switch (s.type) {
    'depart' => s.road.isEmpty ? 'Start driving' : 'Head out on ${s.road}',
    'arrive' => 'You have arrived',
    'roundabout' || 'rotary' || 'roundabout turn' =>
      s.exit == null ? 'Go through the roundabout${_onto(s)}' : 'At the roundabout, take the ${ordinal(s.exit!)} exit${_onto(s)}',
    'merge' => 'Merge${_onto(s)}',
    'on ramp' => 'Take the ramp${_onto(s)}',
    'off ramp' => 'Take the exit${_onto(s)}',
    'fork' => 'Keep ${m.contains('left') ? 'left' : 'right'}${_onto(s)}',
    _ when m == 'uturn' => 'Make a U-turn${_onto(s)}',
    _ when m == 'straight' => 'Continue straight${_onto(s)}',
    _ => 'Turn $m${_onto(s)}',
  };
}

String ordinal(int n) => switch (n) { 1 => '1st', 2 => '2nd', 3 => '3rd', _ => '${n}th' };

IconData maneuverIcon(NavStep s) {
  final m = s.modifier ?? 'straight';
  if (s.type == 'arrive') return Icons.flag;
  if (s.type == 'roundabout' || s.type == 'rotary' || s.type == 'roundabout turn') return Icons.roundabout_left; // India drives on the left
  if (s.type == 'fork') return m.contains('left') ? Icons.fork_left : Icons.fork_right;
  if (s.type == 'merge') return Icons.merge;
  return switch (m) {
    'left' => Icons.turn_left,
    'right' => Icons.turn_right,
    'slight left' => Icons.turn_slight_left,
    'slight right' => Icons.turn_slight_right,
    'sharp left' => Icons.turn_sharp_left,
    'sharp right' => Icons.turn_sharp_right,
    'uturn' => Icons.u_turn_left,
    _ => Icons.straight,
  };
}

/// "In 300 m", "In 1.2 km": rounded the way a voice says it.
String distanceText(double m) {
  if (m >= 1000) return '${(m / 1000).toStringAsFixed(m >= 10000 ? 0 : 1)} km';
  if (m >= 100) return '${(m / 50).round() * 50} m';
  return '${(m / 10).round() * 10} m';
}
