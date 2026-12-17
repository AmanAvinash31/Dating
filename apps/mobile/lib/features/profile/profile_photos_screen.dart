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
  final List<Map<String, dynamic>> _photos = [];
  bool _uploading = false;
  bool _loadingPhotos = true;
  String? _message;
  String? _error;
  String? _busyPhotoId;

  Options get _authOptions => Options(
        headers: {'Authorization': 'Bearer ${widget.accessToken}'},
      );

  @override
  void initState() {
    super.initState();
    _loadPhotos();
  }

  Future<void> _loadPhotos() async {
    if (!mounted) return;
    setState(() {
      _loadingPhotos = true;
      _error = null;
    });
    try {
      final response = await ApiClient.instance.dio.get(
        '/profiles/me/photos',
        options: _authOptions,
      );
      final items = (response.data['items'] as List? ?? [])
          .whereType<Map>()
          .map((item) => Map<String, dynamic>.from(item))
          .toList();
      if (mounted) {
        setState(() {
          _photos
            ..clear()
            ..addAll(items);
        });
      }
    } on DioException catch (error) {
      final data = error.response?.data;
      if (mounted) {
        setState(() {
          _error = data is Map
              ? data['message']?.toString()
              : 'Could not load your photos.';
        });
      }
    } finally {
      if (mounted) setState(() => _loadingPhotos = false);
    }
  }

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

      final finalized = await ApiClient.instance.dio.post(
        '/profiles/me/photos/finalize',
        options: _authOptions,
        data: {'photoId': photoId},
      );

      if (!mounted) return;
      setState(() {
        _message = 'Upload complete. Your photo is waiting for a safety review before it can appear to other members.';
      });
      await _loadPhotos();
      if (mounted && finalized.data['uploaded'] != true) {
        setState(() => _message = 'The upload is still being processed. Refresh your photo list shortly.');
      }
    } on DioException catch (error) {
      final data = error.response?.data;
      final detail = data is Map ? data['message']?.toString() : null;
      if (mounted) {
        setState(() {
          _error = detail ??
              'Photo upload failed. Check your connection and storage configuration.';
        });
      }
    } catch (error) {
      if (mounted) {
        setState(() => _error = error.toString().replaceFirst('Exception: ', ''));
      }
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  Future<void> _setPrimary(String photoId) async {
    setState(() {
      _busyPhotoId = photoId;
      _error = null;
      _message = null;
    });
    try {
      await ApiClient.instance.dio.put(
        '/profiles/me/photos/$photoId/primary',
        options: _authOptions,
      );
      await _loadPhotos();
      if (mounted) setState(() => _message = 'Your primary profile photo has been updated.');
    } on DioException catch (error) {
      final data = error.response?.data;
      if (mounted) {
        setState(() {
          _error = data is Map
              ? data['message']?.toString()
              : 'Could not update your primary photo.';
        });
      }
    } finally {
      if (mounted) setState(() => _busyPhotoId = null);
    }
  }

  Future<void> _deletePhoto(Map<String, dynamic> photo) async {
    final photoId = photo['id'].toString();
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Delete this photo?'),
        content: const Text('This permanently removes the photo from your profile.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Delete photo'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    setState(() {
      _busyPhotoId = photoId;
      _error = null;
      _message = null;
    });
    try {
      await ApiClient.instance.dio.delete(
        '/profiles/me/photos/$photoId',
        options: _authOptions,
      );
      await _loadPhotos();
      if (mounted) setState(() => _message = 'Photo deleted.');
    } on DioException catch (error) {
      final data = error.response?.data;
      if (mounted) {
        setState(() {
          _error = data is Map
              ? data['message']?.toString()
              : 'Could not delete this photo.';
        });
      }
    } finally {
      if (mounted) setState(() => _busyPhotoId = null);
    }
  }

  Widget _photoCard(Map<String, dynamic> photo) {
    final status = photo['moderationStatus']?.toString() ?? 'pending';
    final photoId = photo['id'].toString();
    final isPrimary = photo['isPrimary'] == true;
    final imageUrl = photo['imageUrl']?.toString();
    final busy = _busyPhotoId == photoId;
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: Colors.black12),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          AspectRatio(
            aspectRatio: 4 / 5,
            child: imageUrl != null && imageUrl.isNotEmpty
                ? Image.network(
                    imageUrl,
                    fit: BoxFit.cover,
                    errorBuilder: (_, __, ___) => const Center(
                      child: Icon(Icons.image_not_supported_outlined, size: 36),
                    ),
                  )
                : Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          status == 'pending'
                              ? Icons.hourglass_top_rounded
                              : Icons.image_outlined,
                          size: 34,
                          color: Colors.black45,
                        ),
                        const SizedBox(height: 6),
                        Text(status.replaceAll('_', ' ')),
                      ],
                    ),
                  ),
          ),
          Padding(
            padding: const EdgeInsets.all(10),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        status == 'approved'
                            ? 'Approved'
                            : status == 'rejected'
                                ? 'Not approved'
                                : 'Under review',
                        style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12),
                      ),
                    ),
                    if (isPrimary)
                      const Icon(Icons.star_rounded, color: Color(0xFF176B55), size: 18),
                  ],
                ),
                const SizedBox(height: 8),
                if (status == 'approved' && !isPrimary)
                  TextButton(
                    onPressed: busy ? null : () => _setPrimary(photoId),
                    child: const Text('Make primary'),
                  ),
                TextButton(
                  onPressed: busy ? null : () => _deletePhoto(photo),
                  style: TextButton.styleFrom(foregroundColor: Colors.red.shade700),
                  child: Text(busy ? 'Working…' : 'Delete'),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    const forest = Color(0xFF176B55);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Profile photos'),
        actions: [
          IconButton(
            onPressed: _loadingPhotos ? null : _loadPhotos,
            tooltip: 'Refresh photos',
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 560),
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
                'Choose clear photos of yourself. Only approved photos can appear in discovery.',
                style: TextStyle(color: Colors.black54, height: 1.5),
              ),
              const SizedBox(height: 18),
              if (_error != null) ...[
                Text(_error!, style: const TextStyle(color: Colors.red, height: 1.4)),
                const SizedBox(height: 10),
              ],
              if (_message != null) ...[
                Text(_message!, style: const TextStyle(color: forest, height: 1.4)),
                const SizedBox(height: 10),
              ],
              FilledButton.icon(
                onPressed: _uploading || _photos.length >= 6 ? null : _chooseAndUpload,
                icon: _uploading
                    ? const SizedBox(
                        height: 18,
                        width: 18,
                        child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                      )
                    : const Icon(Icons.photo_library_outlined),
                label: Text(_uploading ? 'Uploading securely…' : 'Add a photo'),
                style: FilledButton.styleFrom(
                  backgroundColor: forest,
                  minimumSize: const Size.fromHeight(52),
                ),
              ),
              const SizedBox(height: 24),
              if (_photos.length >= 6)
                const Padding(
                  padding: EdgeInsets.only(bottom: 12),
                  child: Text(
                    'You have reached the six-photo limit. Delete a photo before adding another.',
                    style: TextStyle(color: Colors.black54),
                  ),
                ),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text('Your photos', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
                  Text('${_photos.length} / 6', style: const TextStyle(color: Colors.black54)),
                ],
              ),
              const SizedBox(height: 12),
              if (_loadingPhotos)
                const Center(
                  child: Padding(
                    padding: EdgeInsets.all(24),
                    child: CircularProgressIndicator(),
                  ),
                ),
              else if (_photos.isEmpty)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 24),
                  child: Text('You have not uploaded any photos yet.', style: TextStyle(color: Colors.black54)),
                )
              else
                GridView.builder(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  itemCount: _photos.length,
                  gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: 2,
                    crossAxisSpacing: 12,
                    mainAxisSpacing: 12,
                    childAspectRatio: 0.67,
                  ),
                  itemBuilder: (context, index) => _photoCard(_photos[index]),
                ),
              const SizedBox(height: 14),
              const Text(
                'JPEG, PNG and WebP · Up to 10 MB each · Pending photos stay private until reviewed.',
                style: TextStyle(fontSize: 12, color: Colors.black54, height: 1.5),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
