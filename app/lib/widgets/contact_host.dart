import 'package:flutter/material.dart';

import '../strings.dart';
import '../util/platform_actions.dart';

/// Call and WhatsApp buttons for the host, e.g. when the socket does not work.
class ContactHost extends StatelessWidget {
  const ContactHost({super.key, required this.phone, required this.launch, this.message = ''});

  final String phone;
  final Future<bool> Function(Uri) launch;

  /// Pre-filled WhatsApp text, e.g. which booking this is about.
  final String message;

  Future<void> _open(BuildContext context, Uri uri) async {
    if (await launch(uri)) return;
    if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(Strings.couldNotOpen(phone))));
  }

  @override
  Widget build(BuildContext context) {
    return Row(children: [
      Expanded(
        child: FilledButton.tonalIcon(
          key: const Key('call-host'),
          onPressed: () => _open(context, callUri(phone)),
          icon: const Icon(Icons.call),
          label: const Text(Strings.callHost),
        ),
      ),
      const SizedBox(width: 8),
      Expanded(
        child: OutlinedButton.icon(
          key: const Key('whatsapp-host'),
          onPressed: () => _open(context, whatsAppUri(phone, message)),
          icon: const Icon(Icons.chat_outlined),
          label: const Text(Strings.whatsAppHost),
        ),
      ),
    ]);
  }
}
