import 'package:flutter/material.dart';

import 'api/api_client.dart';
import 'audio/speaker.dart';
import 'auth/auth_service.dart';
import 'auth/session.dart';
import 'config.dart';
import 'screens/home_shell.dart';
import 'screens/sign_in.dart';
import 'strings.dart';
import 'util/location.dart';

class AmpParkApp extends StatefulWidget {
  const AmpParkApp({super.key, required this.config, required this.auth, required this.api, required this.location, this.speaker});

  final AppConfig config;
  final AuthService auth;
  final ApiClient api;
  final LocationService location;

  /// Reads Listen buttons aloud; without one they do nothing.
  final Speaker? speaker;

  @override
  State<AmpParkApp> createState() => _AmpParkAppState();
}

class _AmpParkAppState extends State<AmpParkApp> {
  late final Session _session = Session(widget.auth, widget.api);
  final _navigatorKey = GlobalKey<NavigatorState>();

  @override
  void initState() {
    super.initState();
    _session.addListener(_closePagesWhenSignedOut);
    _session.start();
  }

  @override
  void dispose() {
    _session.removeListener(_closePagesWhenSignedOut);
    _session.dispose();
    super.dispose();
  }

  /// Sign-in is the home route, so pages and sheets pushed over the shell would otherwise stay on screen after a 401.
  void _closePagesWhenSignedOut() {
    if (!_session.signedIn) _navigatorKey.currentState?.popUntil((route) => route.isFirst);
  }

  @override
  Widget build(BuildContext context) {
    const seed = Color(0xFF00A86B);
    return MaterialApp(
      navigatorKey: _navigatorKey,
      title: Strings.appName,
      theme: ThemeData(colorSchemeSeed: seed, useMaterial3: true),
      darkTheme: ThemeData(colorSchemeSeed: seed, brightness: Brightness.dark, useMaterial3: true),
      // Above the navigator, so pages and bottom sheets opened later can speak too.
      builder: (context, child) => widget.speaker == null ? child! : SpeakerScope(speaker: widget.speaker!, child: child!),
      home: ListenableBuilder(
        listenable: _session,
        builder: (context, _) => _session.signedIn
            ? HomeShell(key: const Key('home-shell'), api: widget.api, location: widget.location, session: _session, auth: widget.auth)
            : SignInScreen(auth: widget.auth, showDevSignIn: widget.config.devAuth, notice: _session.notice),
      ),
    );
  }
}
