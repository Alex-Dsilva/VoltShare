import 'dart:math' as math;

import 'package:latlong2/latlong.dart';

const _earthM = 6371000.0;
double _rad(double deg) => deg * math.pi / 180;

/// Great-circle distance in metres.
double metresBetween(LatLng a, LatLng b) {
  final dLat = _rad(b.latitude - a.latitude);
  final dLng = _rad(b.longitude - a.longitude);
  final h = math.pow(math.sin(dLat / 2), 2) + math.cos(_rad(a.latitude)) * math.cos(_rad(b.latitude)) * math.pow(math.sin(dLng / 2), 2);
  return 2 * _earthM * math.asin(math.min(1, math.sqrt(h)));
}

/// Where [p] lands on the line a→b: the fraction along it (0..1) and the distance to it in metres.
/// Flat-earth maths, fine over the few hundred metres between route points.
({double t, double metres}) projectOnSegment(LatLng p, LatLng a, LatLng b) {
  final k = math.cos(_rad(a.latitude));
  final ax = a.longitude * k, ay = a.latitude, bx = b.longitude * k, by = b.latitude, px = p.longitude * k, py = p.latitude;
  final dx = bx - ax, dy = by - ay;
  final len2 = dx * dx + dy * dy;
  final t = len2 == 0 ? 0.0 : (((px - ax) * dx + (py - ay) * dy) / len2).clamp(0.0, 1.0);
  final on = LatLng(a.latitude + (b.latitude - a.latitude) * t, a.longitude + (b.longitude - a.longitude) * t);
  return (t: t, metres: metresBetween(p, on));
}

/// Adds up a drive from GPS fixes, skipping the noise a parked phone produces.
class DistanceMeter {
  LatLng? _last;
  DateTime? _lastAt;
  double metres = 0;

  /// Returns true if the fix counted. Poor fixes (over 25 m accuracy), jitter under 5 m, and jumps faster
  /// than 200 km/h are ignored; a jump resets the anchor so one bad fix does not add a phantom kilometre.
  bool add(LatLng p, {required double accuracyM, required DateTime at}) {
    if (accuracyM > 25) return false;
    final last = _last, lastAt = _lastAt;
    if (last == null || lastAt == null) {
      _last = p;
      _lastAt = at;
      return true;
    }
    final d = metresBetween(last, p);
    if (d < 5) return false;
    final seconds = at.difference(lastAt).inMilliseconds / 1000;
    _last = p;
    _lastAt = at;
    if (seconds > 0 && d / seconds > 55) return false;
    metres += d;
    return true;
  }
}
