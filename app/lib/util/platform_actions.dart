import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

/// Opens [uri] in another app (a UPI app for `upi://` links). False when nothing can handle it.
Future<bool> launchExternal(Uri uri) async {
  try {
    return await launchUrl(uri, mode: LaunchMode.externalApplication);
  } on Object {
    return false;
  }
}

Future<void> copyToClipboard(String text) => Clipboard.setData(ClipboardData(text: text));
