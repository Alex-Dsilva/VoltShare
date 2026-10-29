import 'dart:typed_data';

import 'package:amppark/api/api_client.dart';
import 'package:amppark/util/photo_upload.dart';
import 'package:flutter_test/flutter_test.dart';

import '../support/backend.dart';
import '../support/fakes.dart';

void main() {
  test('presigns, then PUTs the bytes with the same type and length, and returns the public URL', () async {
    final backend = FakeBackend();
    final bytes = Uint8List.fromList(List.filled(2048, 9));
    final url = await uploadPhoto(backend.api, bytes, 'image/jpeg');

    expect(url, 'https://cdn.test/uploads/u1/x.jpg');
    expect(backend.presignBodies, [
      {'content_type': 'image/jpeg', 'size': 2048},
    ]);
    final put = backend.uploads.single;
    expect(put.headers['content-type'], 'image/jpeg');
    expect(put.contentLength, 2048);
    expect(put.headers.containsKey('authorization'), isFalse);
  });

  test('a 503 from presign surfaces uploads_not_configured', () async {
    final backend = FakeBackend()..onPresign = (r) => jsonResponse({'error': 'uploads_not_configured'}, 503);
    await expectLater(
      uploadPhoto(backend.api, Uint8List(10), 'image/jpeg'),
      throwsA(isA<ApiException>().having((e) => e.code, 'code', 'uploads_not_configured')),
    );
    expect(backend.uploads, isEmpty, reason: 'nothing is uploaded without a presigned URL');
  });
}
