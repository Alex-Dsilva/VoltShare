import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'api/api_client.dart';
import 'app.dart';
import 'audio/speaker.dart';
import 'auth/auth_service.dart';
import 'auth/dev_auth_service.dart';
import 'auth/firebase_auth_service.dart';
import 'config.dart';
import 'notify/notifier.dart';
import 'util/location.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // Draw behind the status and navigation bars (Android 15 enforces this anyway).
  SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  final config = AppConfig.fromEnvironment();
  Notifier.instance = LocalNotifier();
  await Notifier.instance.init().catchError((Object _) {}); // the app works without notifications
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
