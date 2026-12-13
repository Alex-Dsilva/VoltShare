import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:url_launcher/url_launcher.dart';

import 'photo_upload.dart';

/// Opens [uri] in another app (a UPI app for `upi://` links). False when nothing can handle it.
Future<bool> launchExternal(Uri uri) async {
  try {
    return await launchUrl(uri, mode: LaunchMode.externalApplication);
  } on Object {
    return false;
  }
}

Future<void> copyToClipboard(String text) => Clipboard.setData(ClipboardData(text: text));

/// Opens the camera for one photo, compressed so it stays under the server's 5 MB limit.
Future<PickedPhoto?> pickPhotoFromCamera() async {
  final file = await ImagePicker().pickImage(source: ImageSource.camera, imageQuality: 80, maxWidth: 1600);
  if (file == null) return null;
  return (bytes: await file.readAsBytes(), contentType: 'image/jpeg');
}

const _screen = MethodChannel('amppark/screen');

/// Stops the screen from sleeping (navigation). Does nothing where the channel is missing (tests).
Future<void> keepScreenOn(bool on) async {
  try {
    await _screen.invokeMethod<void>('keepOn', on);
  } on Object {
    // no platform side
  }
}

/// "+91 98450 12345" or "9845012345" → the digits a dialer and WhatsApp accept, with India's code.
String phoneDigits(String phone) {
  final d = phone.replaceAll(RegExp(r'[^0-9]'), '');
  return d.length == 10 ? '91$d' : d;
}

Uri callUri(String phone) => Uri(scheme: 'tel', path: '+${phoneDigits(phone)}');
Uri whatsAppUri(String phone, [String text = '']) =>
    Uri.https('wa.me', '/${phoneDigits(phone)}', text.isEmpty ? null : {'text': text});
