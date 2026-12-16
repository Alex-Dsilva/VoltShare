import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';

/// One GPS reading while driving.
class GpsFix {
  const GpsFix({required this.at, required this.accuracyM, required this.speedMps, required this.headingDeg, required this.time});

  final LatLng at;
  final double accuracyM;
  final double speedMps;
  final double headingDeg;
  final DateTime time;
}

abstract class LocationService {
  /// The device position, or null when permission is denied, location is off, or no fix arrives in time.
  Future<LatLng?> current();

  /// Live fixes while driving, kept alive with the screen off by a notification that says [purpose].
  /// Errors (no permission, location off) end the stream with an error.
  Stream<GpsFix> track({required String purpose});
}

class GeolocatorLocationService implements LocationService {
  @override
  // Geolocator's own timeLimit does not fire on some phones (seen on an Oppo CPH2239 with no fix), which left Explore loading forever.
  Future<LatLng?> current() => _current().timeout(const Duration(seconds: 12), onTimeout: () => null);

  static Future<bool> _allowed() async {
    if (!await Geolocator.isLocationServiceEnabled()) return false;
    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) permission = await Geolocator.requestPermission();
    return permission != LocationPermission.denied && permission != LocationPermission.deniedForever;
  }

  @override
  Stream<GpsFix> track({required String purpose}) async* {
    if (!await _allowed()) throw StateError('location unavailable');
    final settings = AndroidSettings(
      accuracy: LocationAccuracy.bestForNavigation,
      distanceFilter: 3,
      intervalDuration: const Duration(seconds: 1),
      foregroundNotificationConfig: ForegroundNotificationConfig(
        notificationTitle: 'VoltShare',
        notificationText: purpose,
        enableWakeLock: true,
        setOngoing: true,
      ),
    );
    yield* Geolocator.getPositionStream(locationSettings: settings).map((p) => GpsFix(
          at: LatLng(p.latitude, p.longitude),
          accuracyM: p.accuracy,
          speedMps: p.speed < 0 ? 0 : p.speed,
          headingDeg: p.heading,
          time: p.timestamp,
        ));
  }

  Future<LatLng?> _current() async {
    try {
      if (!await _allowed()) return null;
      // A recent fix is instant; a fresh one can take long indoors or on cheap GPS.
      final last = await Geolocator.getLastKnownPosition();
      if (last != null && DateTime.now().difference(last.timestamp) < const Duration(minutes: 10)) {
        return LatLng(last.latitude, last.longitude);
      }
      final p = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 10)),
      );
      return LatLng(p.latitude, p.longitude);
    } on Object {
      return null;
    }
  }
}
