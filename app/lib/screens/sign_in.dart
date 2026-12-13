import 'package:flutter/material.dart';

import '../auth/auth_service.dart';
import '../strings.dart';
import '../util/errors.dart';
import '../widgets/listen_button.dart';

class SignInScreen extends StatefulWidget {
  const SignInScreen({super.key, required this.auth, required this.showDevSignIn, this.notice});

  final AuthService auth;
  final bool showDevSignIn;

  /// Shown above the button, e.g. "Your session has expired".
  final String? notice;

  @override
  State<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends State<SignInScreen> {
  bool _busy = false;

  Future<void> _signIn() async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      await widget.auth.signInWithGoogle();
    } on Object catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    return Scaffold(
      body: DecoratedBox(
        // A soft glow of the accent colour from the top, fading into the background.
        decoration: BoxDecoration(
          gradient: RadialGradient(
            center: const Alignment(0, -0.9),
            radius: 1.1,
            colors: [scheme.primary.withValues(alpha: 0.28), scheme.surface],
          ),
        ),
        child: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 420),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Center(
                      child: Container(
                        width: 96,
                        height: 96,
                        decoration: BoxDecoration(
                          color: scheme.primary,
                          borderRadius: BorderRadius.circular(30),
                          boxShadow: [BoxShadow(color: scheme.primary.withValues(alpha: 0.45), blurRadius: 40, spreadRadius: 2)],
                        ),
                        child: Icon(Icons.power, size: 52, color: scheme.onPrimary),
                      ),
                    ),
                    const SizedBox(height: 28),
                    Text(Strings.appName, textAlign: TextAlign.center, style: theme.textTheme.headlineLarge?.copyWith(fontSize: 44)),
                    const SizedBox(height: 10),
                    Text(
                      Strings.signInTagline,
                      textAlign: TextAlign.center,
                      style: theme.textTheme.titleMedium?.copyWith(color: scheme.onSurfaceVariant, fontWeight: FontWeight.w500),
                    ),
                    const SizedBox(height: 20),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        for (final icon in [Icons.directions_car, Icons.two_wheeler]) ...[
                          Container(
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(color: scheme.surfaceContainerHigh, shape: BoxShape.circle),
                            child: Icon(icon, size: 26, color: scheme.onSurfaceVariant),
                          ),
                          const SizedBox(width: 12),
                        ],
                        const ListenButton(text: Strings.signInSpoken),
                      ],
                    ),
                    if (widget.notice != null) ...[
                      const SizedBox(height: 20),
                      Container(
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(color: scheme.secondaryContainer, borderRadius: BorderRadius.circular(16)),
                        child: Text(
                          widget.notice!,
                          textAlign: TextAlign.center,
                          style: theme.textTheme.bodyMedium?.copyWith(color: scheme.onSecondaryContainer),
                        ),
                      ),
                    ],
                    const SizedBox(height: 40),
                    FilledButton.icon(
                      style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(58)),
                      onPressed: _busy ? null : _signIn,
                      icon: _busy
                          ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                          : const Icon(Icons.login),
                      label: const Text(Strings.signInWithGoogle),
                    ),
                    if (widget.showDevSignIn) ...[
                      const SizedBox(height: 12),
                      OutlinedButton(
                        style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(58)),
                        onPressed: _busy ? null : _signIn,
                        child: const Text(Strings.continueAsDev),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
