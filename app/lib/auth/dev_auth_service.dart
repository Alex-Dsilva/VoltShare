import 'dart:async';

import 'auth_service.dart';

/// Debug-only stand-in for Google Sign-In: signs in as a fixed name using the server's `x-dev-user`
/// header (the server must run with DEV_AUTH=1). `AppConfig` refuses this in a release build.
class DevAuthService implements AuthService {
  DevAuthService(this.name);

  final String name;
  final _changes = StreamController<bool>.broadcast();
  bool _signedIn = false;

  void _set(bool value) {
    _signedIn = value;
    _changes.add(value);
  }

  @override
  Stream<bool> get signedIn => _changes.stream;

  @override
  bool get isSignedIn => _signedIn;

  @override
  Future<void> signInWithGoogle() async => _set(true);

  @override
  Future<void> signOut() async => _set(false);

  @override
  Future<void> deleteAccount() async => _set(false);

  @override
  Future<Map<String, String>> authHeaders() async => {'x-dev-user': name};
}
