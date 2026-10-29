import 'package:flutter/material.dart';

/// A plain page of text: the Terms, Privacy policy or grievance contact.
class LegalScreen extends StatelessWidget {
  const LegalScreen({super.key, required this.title, required this.body});

  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(16),
          child: Text(body, style: Theme.of(context).textTheme.bodyLarge),
        ),
      ),
    );
  }
}
