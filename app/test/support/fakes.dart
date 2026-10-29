import 'dart:async';
import 'dart:convert';

import 'package:amppark/api/api_client.dart';
import 'package:amppark/auth/auth_service.dart';
import 'package:amppark/util/location.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:latlong2/latlong.dart';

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
