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
