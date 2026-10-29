import 'package:flutter/foundation.dart';

/// The Android application id. PLACEHOLDER until the founder chooses the real one (release task).
const appPackageName = 'com.example.amppark';

/// Build-time settings from `--dart-define=API_BASE=...`, `--dart-define=AUTH=dev|firebase` and
/// `--dart-define=GOOGLE_SERVER_CLIENT_ID=...` (the Firebase "web client" id, needed for Google Sign-In on Android).
/// A release build can never run with the dev auth stub or a plain-http API.
class AppConfig {
  AppConfig({required this.apiBase, required this.devAuth, required this.isRelease, this.googleServerClientId}) {
    if (isRelease && devAuth) {
      throw StateError('AUTH=dev is not allowed in a release build');
    }
    if (isRelease && !apiBase.startsWith('https://')) {
      throw ArgumentError.value(apiBase, 'apiBase', 'a release build needs an https:// API');
    }
  }

  factory AppConfig.fromEnvironment() => AppConfig(
        apiBase: const String.fromEnvironment('API_BASE', defaultValue: 'http://10.0.2.2:5000'),
        devAuth: const String.fromEnvironment('AUTH', defaultValue: 'firebase') == 'dev',
        isRelease: kReleaseMode,
        googleServerClientId: _serverClientId.isEmpty ? null : _serverClientId,
      );

  static const _serverClientId = String.fromEnvironment('GOOGLE_SERVER_CLIENT_ID');

  final String apiBase;
  final bool devAuth;
  final bool isRelease;
  final String? googleServerClientId;
}
