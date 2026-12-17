import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../../core/api_client.dart';

class ProfilePhotosScreen extends StatefulWidget {
  const ProfilePhotosScreen({super.key, required this.accessToken});

  final String accessToken;

  @override
  State<ProfilePhotosScreen> createState() => _ProfilePhotosScreenState();
}

class _ProfilePhotosScreenState extends State<ProfilePhotosScreen> {
  final _picker = ImagePicker();
  Uint8List? _preview;
  bool _uploading = false;
  String? _message;
  String? _error;

  Options get _authOptions => Options(
        headers: {'Authorization': 'Bearer ${widget.accessToken}'},
      );

  Future<void> _chooseAndUpload() async {
    final file = await _picker.pickImage(
      source: ImageSource.gallery,
      imageQuality: 90,
      maxWidth: 1800,
      maxHeight: 2400,
    );
    if (file == null || !mounted) return;

    setState(() {
      _uploading = true;
      _error = null;
      _message = null;
    });

    try {
      final bytes = await file.readAsBytes();
      if (bytes.isEmpty || bytes.length > 10 * 1024 * 1024) {
        throw Exception('Choose an image no larger than 10 MB.');
      }
      final extension = file.name.toLowerCase().split('.').last;
      final contentType = switch (extension) {
        'jpg' || 'jpeg' => 'image/jpeg',
        'png' => 'image/png',
        'webp' => 'image/webp',
        _ => throw Exception('Use a JPEG, PNG or WebP image.'),
      };

      final upload = await ApiClient.instance.dio.post(
        '/profiles/me/photos/upload-url',
        options: _authOptions,
        data: {'contentType': contentType, 'byteSize': bytes.length},
      );
      final uploadUrl = upload.data['uploadUrl'] as String;
      final photoId = upload.data['photoId'] as String;

      await Dio().put(
        uploadUrl,
        data: Stream.fromIterable([bytes]),
        options: Options(
          headers: {
            'Content-Type': contentType,
            'Content-Length': bytes.length,
          },
          contentType: contentType,
          responseType: ResponseType.plain,
        ),
      );

      await ApiClient.instance.dio.post(
        '/profiles/me/photos/finalize',
        options: _authOptions,
        data: {'photoId': photoId},
      );

      if (!mounted) return;
      setState(() {
        _preview = bytes;
        _message = 'Upload complete. Your photo is waiting for a safety review before it can appear to other members.';
      });
    } on DioException catch (error) {
      final data = error.response?.data;
      final detail = data is Map ? data['message']?.toString() : null;
      setState(() => _error = detail ?? 'Photo upload failed. Check your connection and storage configuration.');
    } catch (error) {
      setState(() => _error = error.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    const forest = Color(0xFF176B55);
    return Scaffold(
      appBar: AppBar(title: const Text('Profile photos')),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 500),
          child: ListView(
            padding: const EdgeInsets.all(24),
            children: [
              Text(
                'Show a little more of you.',
                style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
              ),
              const SizedBox(height: 10),
              const Text(
                'Choose a clear photo of yourself. Photos stay private until they pass moderation.',
                style: TextStyle(color: Colors.black54, height: 1.5),
              ),
              const SizedBox(height: 24),
              AspectRatio(
                aspectRatio: 4 / 5,
                child: Container(
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(22),
                    border: Border.all(color: Colors.black12),
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: _preview == null
                      ? const Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(Icons.add_a_photo_outlined, size: 44, color: forest),
                            SizedBox(height: 12),
                            Text('Your selected photo preview'),
                          ],
                        )
                      : Image.memory(_preview!, fit: BoxFit.cover),
                ),
              ),
              const SizedBox(height: 18),
              if (_error != null) ...[
                Text(_error!, style: const TextStyle(color: Colors.red, height: 1.4)),
                const SizedBox(height: 12),
              ],
              if (_message != null) ...[
                Text(_message!, style: const TextStyle(color: forest, height: 1.4)),
                const SizedBox(height: 12),
              ],
              FilledButton.icon(
                onPressed: _uploading ? null : _chooseAndUpload,
                icon: _uploading
                    ? const SizedBox(
                        height: 18,
                        width: 18,
                        child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                      )
                    : const Icon(Icons.photo_library_outlined),
                label: Text(_uploading ? 'Uploading securely…' : 'Choose a photo'),
                style: FilledButton.styleFrom(
                  backgroundColor: forest,
                  minimumSize: const Size.fromHeight(54),
                ),
              ),
              const SizedBox(height: 14),
              const Text(
                'Accepted formats: JPEG, PNG and WebP. Maximum size: 10 MB. Uploads are not automatically approved.',
                style: TextStyle(fontSize: 12, color: Colors.black54, height: 1.5),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
