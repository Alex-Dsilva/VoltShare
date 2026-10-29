import 'dart:async';

import 'package:flutter/foundation.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../strings.dart';
import 'auth_service.dart';

/// Who is signed in, their server profile, and what to tell them if the session ended.
class Session extends ChangeNotifier {
  Session(this.auth, this.api) {
    api.onUnauthorized = _expired;
  }

  final AuthService auth;
  final ApiClient api;

  Profile? profile;
  String? notice;
  bool _signedIn = false;
  StreamSubscription<bool>? _subscription;

  bool get signedIn => _signedIn;

  Future<void> start() async {
    _signedIn = auth.isSignedIn;
    _subscription = auth.signedIn.listen(_changed);
    if (_signedIn) await _loadProfile();
    notifyListeners();
  }

  Future<void> _changed(bool signedIn) async {
    _signedIn = signedIn;
    if (signedIn) {
      notice = null;
      notifyListeners();
      await _loadProfile();
    } else {
      profile = null;
    }
    notifyListeners();
  }

  /// A failed load (offline) leaves the user signed in with no profile; screens that need it can retry.
  Future<void> _loadProfile() async {
    try {
      profile = await api.me();
    } on Object {
      profile = null;
    }
  }

  Future<void> reloadProfile() async {
    await _loadProfile();
    notifyListeners();
  }

  void updateProfile(Profile updated) {
    profile = updated;
    notifyListeners();
  }

  void _expired() {
    notice = Strings.errUnauthorized;
    unawaited(auth.signOut());
  }

  void setNotice(String? text) {
    notice = text;
    notifyListeners();
  }

  Future<void> signOut() => auth.signOut();

  @override
  void dispose() {
    _subscription?.cancel();
    super.dispose();
  }
}
