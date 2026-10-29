import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/material.dart';

import 'api/api_client.dart';
import 'app.dart';
import 'audio/speaker.dart';
import 'auth/auth_service.dart';
import 'auth/dev_auth_service.dart';
import 'auth/firebase_auth_service.dart';
import 'config.dart';
import 'util/location.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final config = AppConfig.fromEnvironment();
  final AuthService auth;
  if (config.devAuth) {
    auth = DevAuthService('dev-user');
  } else {
    await Firebase.initializeApp();
    auth = FirebaseAuthService(serverClientId: config.googleServerClientId);
  }
  runApp(AmpParkApp(
    config: config,
    auth: auth,
    api: ApiClient(baseUrl: config.apiBase, auth: auth),
    location: GeolocatorLocationService(),
    speaker: TtsSpeaker(),
  ));
}
