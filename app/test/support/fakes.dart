import 'dart:async';
import 'dart:convert';

import 'package:amppark/api/api_client.dart';
import 'package:amppark/audio/speaker.dart';
import 'package:amppark/auth/auth_service.dart';
import 'package:amppark/util/location.dart';
import 'package:flutter/widgets.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:latlong2/latlong.dart';

/// Records what it was asked to say; speaking lasts until the test completes [gate].
class FakeSpeaker implements Speaker {
  final spokenTexts = <String>[];
  var stops = 0;
  Completer<void>? gate;

  @override
  Future<void> speak(String text) {
    spokenTexts.add(text);
    return gate?.future ?? Future.value();
  }

  @override
  Future<void> stop() async {
    stops++;
  }
}

/// Puts [speaker] above [child] the way the app does, so Listen buttons can be tapped in a test.
Widget withSpeaker(FakeSpeaker speaker, Widget child) => SpeakerScope(speaker: speaker, child: child);

/// An AuthService the test controls by hand.
class FakeAuthService implements AuthService {
  final _changes = StreamController<bool>.broadcast();
  bool _signedIn = false;
  int signIns = 0;
  int signOuts = 0;
  int deletes = 0;

  /// While set, signInWithGoogle waits for it, so a test can tap again mid sign-in.
  Completer<void>? signInGate;

  /// If set, signInWithGoogle throws it.
  Object? signInError;

  /// If true, the next deleteAccount() fails with ReauthRequiredException (Firebase's requires-recent-login).
  bool reauthOnce = false;

  void setSignedIn(bool value) {
    _signedIn = value;
    _changes.add(value);
  }

  @override
  Stream<bool> get signedIn => _changes.stream;

  @override
  bool get isSignedIn => _signedIn;

  @override
  Future<void> signInWithGoogle() async {
    signIns++;
    if (signInGate != null) await signInGate!.future;
    if (signInError != null) throw signInError!;
    setSignedIn(true);
  }

  @override
  Future<void> signOut() async {
    signOuts++;
    setSignedIn(false);
  }

  @override
  Future<void> deleteAccount() async {
    deletes++;
    if (reauthOnce) {
      reauthOnce = false;
      throw ReauthRequiredException();
    }
    setSignedIn(false);
  }

  @override
  Future<Map<String, String>> authHeaders() async => {'authorization': 'Bearer fake'};
}

const profileJson = {
  'id': 'u1',
  'email': 'asha@example.com',
  'full_name': 'Asha',
  'phone': null,
  'ev_model': null,
  'vehicle_reg': null,
  'upi_id': null,
};

http.Response jsonResponse(Object body, [int status = 200]) =>
    http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json'});

ApiClient apiWith(MockClientHandler handler, TokenSource auth) =>
    ApiClient(baseUrl: 'https://api.test', auth: auth, client: MockClient(handler));

/// A LocationService the test controls; null means permission denied.
class FakeLocation implements LocationService {
  FakeLocation([this.position]);

  LatLng? position;
  int calls = 0;

  @override
  Future<LatLng?> current() async {
    calls++;
    return position;
  }

  /// Push fixes into a screen that is tracking.
  final fixes = StreamController<GpsFix>.broadcast();

  @override
  Stream<GpsFix> track({required String purpose}) => fixes.stream;
}

/// A listing as the API returns it.
Map<String, dynamic> listingJson(
  String id,
  String title, {
  int charging = 3500,
  int parking = 2500,
  String services = 'PARKING_AND_CHARGING',
  String badge = 'HOST_ACTIVE',
  double reliability = 0.98,
  double? distanceKm,
  String hostId = 'host-1',
  int overnight = 0,
}) =>
    {
      'id': id,
      'title': title,
      'address': 'NH-275, Maddur',
      'latitude': 12.58,
      'longitude': 77.05,
      'services_offered': services,
      'charging_price_per_hr': charging,
      'parking_price_per_hr': parking,
      'overnight_price_per_night': overnight,
      'socket_type': '16A Heavy Duty',
      'status': 'VERIFIED_WORKING',
      'verification_badge': badge,
      'reliability_score': reliability,
      'photo_url': null,
      'available': true,
      'last_pinged_at': '2026-10-29T08:00:00.000Z',
      'created_at': '2026-09-29T12:00:00.000Z',
      'host': {'id': hostId},
      'distance_km': ?distanceKm,
    };

/// A vehicle as /api/ev/database returns it.
const olaJson = {
  'id': 'ola-s1-pro-gen2',
  'category': '2W Scooter / Bike',
  'brand': 'Ola Electric',
  'modelName': 'Ola S1 Pro Gen 2 (4.0 kWh)',
  'batteryCapacityKwh': 4.0,
  'usableCapacityKwh': 3.8,
  'socket15aMaxKw': 1.0,
  'avgEfficiencyWhPerKm': 32,
  'realWorldRangeKm': 135,
};

/// A booking as the API returns it to its driver.
Map<String, dynamic> bookingJson({
  String id = 'bk-1234567890',
  int amountPaise = 6000,
  String status = 'CONFIRMED',
  String service = 'PARKING_AND_CHARGING',
  String? paidConfirmedAt,
  DateTime? start,
  Map<String, dynamic>? payment,
  String title = 'Sri Ganesh Dhaba',
}) {
  final s = (start ?? DateTime.utc(2026, 10, 30, 4, 30)).toUtc();
  return {
    'id': id,
    'listing_id': 'l1',
    'listing_title': title,
    'listing_address': 'NH-275, Maddur',
    'latitude': 12.58,
    'longitude': 77.05,
    'service_selected': service,
    'start_at': s.toIso8601String(),
    'end_at': s.add(const Duration(hours: 1)).toIso8601String(),
    'duration_hours': 1,
    'vehicle_reg': 'KA01EV1234',
    'amount_paise': amountPaise,
    'paid_confirmed_at': paidConfirmedAt,
    'status': status,
    'payment': status == 'CANCELLED' || status == 'NO_SHOW'
        ? null
        : (payment ??
            {
              'method': 'UPI_DIRECT',
              'payee_vpa': 'ganesh@okaxis',
              'payee_name': 'Sri Ganesh',
              'amount_paise': amountPaise,
              'note': 'AMPPARK-${id.substring(id.length - 6)}',
            }),
    'host_phone': status == 'CANCELLED' ? null : '9876543210',
  };
}
