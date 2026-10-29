import 'dart:typed_data';

import '../api/api_client.dart';

/// A photo the host took, ready to upload.
typedef PickedPhoto = ({Uint8List bytes, String contentType});

/// Gets a presigned URL, uploads the bytes straight to storage, and returns the photo's public URL.
Future<String> uploadPhoto(ApiClient api, Uint8List bytes, String contentType) async {
  final upload = await api.presign(contentType: contentType, size: bytes.length);
  await api.putPhoto(upload, bytes, contentType);
  return upload.publicUrl;
}
