import 'dart:async';
import 'dart:convert';

import 'package:amppark/api/api_client.dart';
import 'package:amppark/auth/auth_service.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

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
