import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:go_router/go_router.dart';
import 'package:latlong2/latlong.dart';

import '../../core/router.dart';
import '../../core/theme.dart';
import '../../models/property_models.dart';
import '../../providers/auth_providers.dart';
import '../../providers/favorite_providers.dart';
import '../../services/chat_service.dart';
import '../../services/property_service.dart';

// --------------------------------------------------
// Formatting helpers
// --------------------------------------------------

String formatPrice(double price) {
  final fixedPrice = price.toStringAsFixed(2);
  final parts = fixedPrice.split('.');

  final integerPart = parts[0];
  final decimalPart = parts[1].replaceFirst(RegExp(r'0+$'), '');

  final groupedInteger = integerPart.replaceAllMapped(
    RegExp(r'\B(?=(\d{3})+(?!\d))'),
    (_) => ' ',
  );

  final formattedPrice = decimalPart.isEmpty
      ? groupedInteger
      : '$groupedInteger,$decimalPart';

  return '$formattedPrice TND';
}

String formatNullable(num? value, [String suffix = '']) {
  return value == null ? '—' : '$value$suffix';
}

String getPropertyTypeLabel(String type) {
  const labels = <String, String>{
    'apartment': 'Apartment',
    'house': 'House',
    'villa': 'Villa',
    'land': 'Land',
    'office': 'Office',
    'shop': 'Shop',
  };

  return labels[type] ?? type;
}

// --------------------------------------------------
// Property Details Screen
// --------------------------------------------------

class PropertyDetailsScreen extends ConsumerStatefulWidget {
  const PropertyDetailsScreen({
    super.key,
    required this.propertyId,
    this.chatService,
    this.loadProperty,
  });

  final String propertyId;
  final ChatService? chatService;
  final Future<PropertyWithRelations> Function(String propertyId)? loadProperty;

  @override
  ConsumerState<PropertyDetailsScreen> createState() =>
      _PropertyDetailsScreenState();
}

class _PropertyDetailsScreenState extends ConsumerState<PropertyDetailsScreen> {
  late final PropertyService _propertyService = PropertyService();
  late final ChatService _chatService = widget.chatService ?? ChatService();

  PropertyWithRelations? _property;

  bool _loading = true;
  bool _contactingOwner = false;

  String? _loadError;

  int _activeImageIndex = 0;

  final PageController _imageController = PageController();

  // -----------------------------------------------
  // Lifecycle
  // -----------------------------------------------

  @override
  void initState() {
    super.initState();
    _loadProperty();
    _loadFavoriteIds();
  }

  Future<void> _loadFavoriteIds() async {
    if (ref.read(sessionProvider) == null) return;
    await ref.read(favoritePropertyIdsProvider.notifier).load();
  }

  @override
  void didUpdateWidget(covariant PropertyDetailsScreen oldWidget) {
    super.didUpdateWidget(oldWidget);

    if (oldWidget.propertyId != widget.propertyId) {
      _loadProperty();
    }
  }

  @override
  void dispose() {
    _imageController.dispose();
    super.dispose();
  }

  // -----------------------------------------------
  // Load property from Supabase
  // -----------------------------------------------

  Future<void> _loadProperty() async {
    if (widget.propertyId.trim().isEmpty) {
      setState(() {
        _loadError = 'The property ID is invalid.';
        _loading = false;
      });
      return;
    }

    setState(() {
      _loading = true;
      _loadError = null;
    });

    try {
      final loader = widget.loadProperty;
      final result = loader == null
          ? await _propertyService.getPropertyById(widget.propertyId)
          : await loader(widget.propertyId);

      if (!mounted) return;

      setState(() {
        _property = result;
        _activeImageIndex = 0;
      });

      if (_imageController.hasClients) {
        _imageController.jumpToPage(0);
      }
    } catch (error) {
      debugPrint('Failed to load property details: $error');

      if (!mounted) return;

      setState(() {
        _loadError = error.toString().contains('Property not found.')
            ? 'This property could not be found.'
            : 'Unable to load this property. Please check your connection and try again.';
      });
    } finally {
      if (mounted) {
        setState(() {
          _loading = false;
        });
      }
    }
  }

  // -----------------------------------------------
  // Back navigation
  // -----------------------------------------------

  void _goBack() {
    if (context.canPop()) {
      context.pop();
    }
  }

  // -----------------------------------------------
  // Favorite
  // -----------------------------------------------

  Future<void> _toggleFavorite() async {
    if (ref.read(sessionProvider) == null) {
      context.push(AppRoutes.loginLocation(from: AppRoutes.favorites));
      return;
    }

    final notifier = ref.read(favoritePropertyIdsProvider.notifier);
    final wasFavorited = ref
        .read(favoritePropertyIdsProvider)
        .contains(widget.propertyId);

    try {
      if (wasFavorited) {
        await notifier.remove(widget.propertyId);
      } else {
        await notifier.add(widget.propertyId);
      }
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            error.toString().startsWith('Exception:')
                ? error.toString().substring('Exception:'.length).trim()
                : error.toString(),
          ),
        ),
      );
    }
  }

  Future<void> _contactOwner(PropertyWithRelations property) async {
    final userId = ref.read(sessionProvider)?.user.id;
    if (userId == null) {
      context.push(AppRoutes.loginLocation(from: AppRoutes.chats));
      return;
    }
    if (userId == property.ownerId || _contactingOwner) return;

    setState(() => _contactingOwner = true);
    try {
      final chatId = await _chatService.getOrCreateChat(
        property.id,
        property.ownerId,
      );
      if (!mounted) return;
      context.push(AppRoutes.chatLocation(chatId));
    } catch (error) {
      debugPrint('Failed to open property owner chat: $error');
      if (!mounted) return;
      final message = error.toString().startsWith('Exception:')
          ? error.toString().substring('Exception:'.length).trim()
          : error.toString();
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(message)));
    } finally {
      if (mounted) setState(() => _contactingOwner = false);
    }
  }

  Widget _buildContactOwner(PropertyWithRelations property) {
    final currentUserId = ref.watch(sessionProvider)?.user.id;
    if (currentUserId == property.ownerId) return const SizedBox.shrink();

    return SizedBox(
      width: double.infinity,
      height: 52,
      child: FilledButton.icon(
        onPressed: _contactingOwner ? null : () => _contactOwner(property),
        icon: _contactingOwner
            ? const SizedBox.square(
                dimension: 18,
                child: CircularProgressIndicator(
                  strokeWidth: 2,
                  color: AppColors.onPrimary,
                ),
              )
            : const Icon(Icons.chat_bubble_outline),
        label: Text(_contactingOwner ? 'Opening chat...' : 'Contact Owner'),
      ),
    );
  }

  // -----------------------------------------------
  // Loading screen
  // -----------------------------------------------

  Widget _buildLoadingScreen() {
    return Scaffold(
      backgroundColor: AppColors.background,
      body: SafeArea(
        child: Semantics(
          label: 'Loading property details',
          liveRegion: true,
          child: SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  height: 350,
                  width: double.infinity,
                  color: AppColors.surfaceVariant,
                ),
                Padding(
                  padding: const EdgeInsets.all(20),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      _loadingBlock(width: 120, height: 28),
                      const SizedBox(height: 14),
                      _loadingBlock(width: 230, height: 34),
                      const SizedBox(height: 10),
                      _loadingBlock(width: 180, height: 18),
                      const SizedBox(height: 26),
                      Row(
                        children: [
                          for (var index = 0; index < 3; index++) ...[
                            Expanded(child: _loadingBlock(height: 96)),
                            if (index < 2) const SizedBox(width: 8),
                          ],
                        ],
                      ),
                      const SizedBox(height: 28),
                      _loadingBlock(width: 170, height: 22),
                      const SizedBox(height: 12),
                      _loadingBlock(height: 70),
                      const SizedBox(height: 28),
                      _loadingBlock(width: 140, height: 22),
                      const SizedBox(height: 12),
                      _loadingBlock(height: 180),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _loadingBlock({double? width, required double height}) {
    return Container(
      width: width,
      height: height,
      decoration: BoxDecoration(
        color: AppColors.surfaceVariant,
        borderRadius: BorderRadius.circular(14),
      ),
    );
  }

  // -----------------------------------------------
  // Error screen
  // -----------------------------------------------

  Widget _buildErrorScreen() {
    return Scaffold(
      backgroundColor: AppColors.background,
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(
                  Icons.error_outline,
                  size: 42,
                  color: AppColors.error,
                ),
                const SizedBox(height: 16),
                Text(
                  _loadError ?? 'This property could not be found.',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontFamily: AppFontConfig.fontFamily,
                    fontSize: 14,
                    color: AppColors.error,
                  ),
                ),
                const SizedBox(height: 20),
                SizedBox(
                  height: 44,
                  child: ElevatedButton(
                    onPressed: _loadProperty,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.primary,
                      foregroundColor: AppColors.onPrimary,
                      padding: const EdgeInsets.symmetric(horizontal: 24),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(16),
                      ),
                    ),
                    child: Text(
                      'Try again',
                      style: TextStyle(
                        fontFamily: AppFontConfig.fontFamily,
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ),
                TextButton(
                  onPressed: _goBack,
                  child: Text(
                    'Go back',
                    style: TextStyle(
                      fontFamily: AppFontConfig.fontFamily,
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                      color: AppColors.primary,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  // -----------------------------------------------
  // Top bar
  // -----------------------------------------------

  Widget _buildTopBar() {
    final favorited = ref
        .watch(favoritePropertyIdsProvider)
        .contains(widget.propertyId);

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Material(
            color: AppColors.surface.withValues(alpha: 0.94),
            shape: const CircleBorder(),
            child: InkWell(
              onTap: _goBack,
              customBorder: const CircleBorder(),
              child: Semantics(
                label: 'Go back',
                button: true,
                child: SizedBox(
                  width: 48,
                  height: 48,
                  child: Icon(
                    Icons.arrow_back,
                    size: 22,
                    color: AppColors.onSurface,
                  ),
                ),
              ),
            ),
          ),
          Material(
            color: AppColors.surface.withValues(alpha: 0.94),
            shape: const CircleBorder(),
            child: IconButton(
              icon: Icon(
                favorited ? Icons.favorite : Icons.favorite_border,
                color: favorited ? AppColors.favorite : AppColors.secondary,
              ),
              onPressed: _toggleFavorite,
              tooltip: favorited ? 'Remove from favorites' : 'Add to favorites',
            ),
          ),
        ],
      ),
    );
  }

  // -----------------------------------------------
  // Property image gallery
  // -----------------------------------------------

  Widget _buildImageGallery(List<PropertyImage> images) {
    return SizedBox(
      height: 350,
      width: double.infinity,
      child: Stack(
        fit: StackFit.expand,
        children: [
          if (images.isEmpty)
            ColoredBox(
              color: AppColors.surfaceVariant,
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  const Icon(
                    Icons.home_outlined,
                    size: 56,
                    color: AppColors.secondary,
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'No images available',
                    style: Theme.of(context).textTheme.bodyMedium
                        ?.copyWith(color: AppColors.secondary),
                  ),
                ],
              ),
            )
          else
            PageView.builder(
              controller: _imageController,
              itemCount: images.length,
              onPageChanged: (index) {
                setState(() {
                  _activeImageIndex = index;
                });
              },
              itemBuilder: (context, index) {
                return Semantics(
                  label: 'Property photo ${index + 1} of ${images.length}',
                  child: Image.network(
                    images[index].imageUrl,
                    fit: BoxFit.cover,
                    errorBuilder: (context, error, stackTrace) {
                      return const ColoredBox(
                        color: AppColors.surfaceVariant,
                        child: Center(
                          child: Icon(
                            Icons.broken_image_outlined,
                            size: 48,
                            color: AppColors.secondary,
                          ),
                        ),
                      );
                    },
                    loadingBuilder: (context, child, loadingProgress) {
                      if (loadingProgress == null) return child;

                      return const ColoredBox(
                        color: AppColors.surfaceVariant,
                        child: Center(
                          child: CircularProgressIndicator(
                            color: AppColors.primary,
                          ),
                        ),
                      );
                    },
                  ),
                );
              },
            ),
          const IgnorePointer(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.bottomCenter,
                  end: Alignment.center,
                  colors: [Color(0x55000000), Colors.transparent],
                ),
              ),
            ),
          ),
          if (images.isNotEmpty)
            Positioned(
              right: 16,
              bottom: 16,
              child: Semantics(
                label: 'Photo ${_activeImageIndex + 1} of ${images.length}',
                child: ExcludeSemantics(
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 7,
                    ),
                    decoration: BoxDecoration(
                      color: const Color(0xB3000000),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      '${_activeImageIndex + 1} / ${images.length}',
                      style: const TextStyle(
                        color: Colors.white,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }

  // -----------------------------------------------
  // Price and title
  // -----------------------------------------------

  Widget _buildPriceAndTitle(PropertyWithRelations property) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          formatPrice(property.price),
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: TextStyle(
            fontFamily: AppFontConfig.fontFamily,
            fontSize: 30,
            height: 1.15,
            fontWeight: FontWeight.w700,
            color: AppColors.primary,
          ),
        ),
        if (property.listingType == 'rent') ...[
          const SizedBox(height: 2),
          Text(
            'per month',
            style: TextStyle(
              fontFamily: AppFontConfig.fontFamily,
              fontSize: 14,
              color: AppColors.secondary,
            ),
          ),
        ],
        const SizedBox(height: 10),
        Text(
          property.title,
          maxLines: 3,
          overflow: TextOverflow.ellipsis,
          style: TextStyle(
            fontFamily: AppFontConfig.fontFamily,
            fontSize: 23,
            height: 1.25,
            fontWeight: FontWeight.w600,
            color: AppColors.onSurface,
          ),
        ),
      ],
    );
  }

  // -----------------------------------------------
  // Location
  // -----------------------------------------------

  Widget _buildLocation(PropertyWithRelations property) {
    final location = property.address != null
        ? '${property.address}, ${property.city}'
        : property.city;

    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Icon(
          Icons.location_on_outlined,
          size: 18,
          color: AppColors.secondary,
        ),
        const SizedBox(width: 6),
        Expanded(
          child: Text(
            location,
            style: TextStyle(
              fontFamily: AppFontConfig.fontFamily,
              fontSize: 14,
              color: AppColors.secondary,
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildPropertyMap(PropertyWithRelations property) {
    final latitude = property.latitude;
    final longitude = property.longitude;
    final hasValidCoordinates =
        latitude != null &&
        longitude != null &&
        latitude.isFinite &&
        longitude.isFinite &&
        latitude >= -90 &&
        latitude <= 90 &&
        longitude >= -180 &&
        longitude <= 180;

    if (!hasValidCoordinates) {
      return Container(
        height: 220,
        width: double.infinity,
        alignment: Alignment.center,
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: AppColors.surfaceVariant,
          borderRadius: BorderRadius.circular(18),
        ),
        child: const Text(
          'Map unavailable: property coordinates are not available.',
          textAlign: TextAlign.center,
          style: TextStyle(color: AppColors.secondary),
        ),
      );
    }

    final propertyLocation = LatLng(latitude, longitude);

    return ClipRRect(
      borderRadius: BorderRadius.circular(18),
      child: SizedBox(
        height: 220,
        width: double.infinity,
        child: FlutterMap(
          options: MapOptions(initialCenter: propertyLocation, initialZoom: 15),
          children: [
            TileLayer(
              urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
              userAgentPackageName: 'com.example.immobilier',
            ),
            MarkerLayer(
              markers: [
                Marker(
                  point: propertyLocation,
                  width: 40,
                  height: 40,
                  child: const Icon(
                    Icons.location_on,
                    color: AppColors.primary,
                    size: 40,
                  ),
                ),
              ],
            ),
            RichAttributionWidget(
              attributions: [
                TextSourceAttribution('OpenStreetMap contributors'),
              ],
            ),
          ],
        ),
      ),
    );
  }

  // -----------------------------------------------
  // Property tags
  // -----------------------------------------------

  Widget _buildTags(PropertyWithRelations property) {
    final statusLabel = switch (property.status) {
      'active' => 'Available',
      'sold' => 'Sold',
      'rented' => 'Rented',
      'hidden' => 'Hidden',
      _ => property.status,
    };
    final tags = [
      getPropertyTypeLabel(property.propertyType),
      property.listingType == 'sale' ? 'For sale' : 'For rent',
      statusLabel,
    ];

    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: tags.map((tag) {
        return Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(color: AppColors.outlineVariant),
          ),
          child: Text(
            tag,
            style: TextStyle(
              fontFamily: AppFontConfig.fontFamily,
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: tag == 'Available'
                  ? AppColors.success
                  : AppColors.onSurfaceVariant,
            ),
          ),
        );
      }).toList(),
    );
  }

  // -----------------------------------------------
  // Property specifications
  // -----------------------------------------------

  Widget _buildSpecification({
    required IconData icon,
    required String label,
    required String value,
  }) {
    return Expanded(
      child: Container(
        constraints: const BoxConstraints(minHeight: 104),
        padding: const EdgeInsets.all(8),
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(18),
        ),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, size: 22, color: AppColors.primary),
            const SizedBox(height: 6),
            Text(
              value,
              style: TextStyle(
                fontFamily: AppFontConfig.fontFamily,
                fontSize: 16,
                fontWeight: FontWeight.w600,
                color: AppColors.onSurface,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              label,
              style: TextStyle(
                fontFamily: AppFontConfig.fontFamily,
                fontSize: 12,
                color: AppColors.secondary,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSpecifications(PropertyWithRelations property) {
    return Row(
      children: [
        _buildSpecification(
          icon: Icons.aspect_ratio_outlined,
          label: 'Surface',
          value: formatNullable(property.surfaceM2, ' m²'),
        ),
        const SizedBox(width: 8),
        _buildSpecification(
          icon: Icons.bed_outlined,
          label: 'Rooms',
          value: formatNullable(property.rooms),
        ),
        const SizedBox(width: 8),
        _buildSpecification(
          icon: Icons.water_drop_outlined,
          label: 'Bathrooms',
          value: formatNullable(property.bathrooms),
        ),
      ],
    );
  }

  // -----------------------------------------------
  // Description
  // -----------------------------------------------

  Widget _buildDescription(PropertyWithRelations property) {
    final description = property.description?.trim().isNotEmpty == true
        ? property.description!.trim()
        : 'No description provided.';

    return Text(
      description,
      style: TextStyle(
        fontFamily: AppFontConfig.fontFamily,
        fontSize: 14,
        height: 1.7,
        color: AppColors.onSurface,
      ),
    );
  }

  // -----------------------------------------------
  // Owner
  // -----------------------------------------------

  Widget _buildOwner(PropertyWithRelations property) {
    final owner = property.profiles;

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(18),
      ),
      child: Row(
        children: [
          if (owner?.avatarUrl != null && owner!.avatarUrl!.isNotEmpty)
            ClipOval(
              child: Image.network(
                owner.avatarUrl!,
                width: 48,
                height: 48,
                fit: BoxFit.cover,
                errorBuilder: (context, error, stackTrace) {
                  return _buildOwnerAvatarPlaceholder();
                },
              ),
            )
          else
            _buildOwnerAvatarPlaceholder(),

          const SizedBox(width: 12),

          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  owner?.fullName?.isNotEmpty == true
                      ? owner!.fullName!
                      : 'Property owner',
                  style: TextStyle(
                    fontFamily: AppFontConfig.fontFamily,
                    fontSize: 16,
                    fontWeight: FontWeight.w600,
                    color: AppColors.onSurface,
                  ),
                ),
                if (owner?.phone != null && owner!.phone!.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(
                    owner.phone!,
                    style: TextStyle(
                      fontFamily: AppFontConfig.fontFamily,
                      fontSize: 14,
                      color: AppColors.secondary,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildOwnerAvatarPlaceholder() {
    return Container(
      width: 48,
      height: 48,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: AppColors.background,
      ),
      child: const Icon(Icons.person, size: 22, color: AppColors.secondary),
    );
  }

  // -----------------------------------------------
  // Section
  // -----------------------------------------------

  Widget _buildSection({required String title, required Widget child}) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: TextStyle(
            fontFamily: AppFontConfig.fontFamily,
            fontSize: 20,
            fontWeight: FontWeight.w600,
            color: AppColors.onSurface,
          ),
        ),
        const SizedBox(height: 12),
        child,
      ],
    );
  }

  // -----------------------------------------------
  // Build
  // -----------------------------------------------

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return AnnotatedRegion<SystemUiOverlayStyle>(
        value: SystemUiOverlayStyle.dark,
        child: _buildLoadingScreen(),
      );
    }

    if (_loadError != null || _property == null) {
      return AnnotatedRegion<SystemUiOverlayStyle>(
        value: SystemUiOverlayStyle.dark,
        child: _buildErrorScreen(),
      );
    }

    final property = _property!;

    final images = List<PropertyImage>.from(property.propertyImages)
      ..sort((first, second) => first.position.compareTo(second.position));
    final isOwner = ref.watch(sessionProvider)?.user.id == property.ownerId;

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.dark,
      child: Scaffold(
        backgroundColor: AppColors.background,
        body: SafeArea(
          top: true,
          bottom: false,
          child: Column(
            children: [
              Expanded(
                child: SingleChildScrollView(
                  physics: const BouncingScrollPhysics(),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Stack(
                        children: [
                          _buildImageGallery(images),
                          Positioned(
                            top: 8,
                            left: 0,
                            right: 0,
                            child: _buildTopBar(),
                          ),
                        ],
                      ),

                      Padding(
                        padding: const EdgeInsets.fromLTRB(20, 24, 20, 32),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            _buildTags(property),

                            const SizedBox(height: 16),

                            _buildPriceAndTitle(property),

                            const SizedBox(height: 12),

                            _buildLocation(property),

                            const SizedBox(height: 24),

                            _buildSection(
                              title: 'At a glance',
                              child: _buildSpecifications(property),
                            ),

                            const SizedBox(height: 24),

                            _buildSection(
                              title: 'About this property',
                              child: _buildDescription(property),
                            ),

                            const SizedBox(height: 24),

                            _buildSection(
                              title: 'Location',
                              child: _buildPropertyMap(property),
                            ),

                            const SizedBox(height: 24),

                            _buildSection(
                              title: 'Listed by',
                              child: _buildOwner(property),
                            ),

                            const SizedBox(height: 32),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
        bottomNavigationBar: isOwner
            ? null
            : SafeArea(
                top: false,
                child: Container(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
                  decoration: BoxDecoration(
                    color: AppColors.surface,
                    border: Border(
                      top: BorderSide(color: AppColors.outlineVariant),
                    ),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        flex: 5,
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              formatPrice(property.price),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: Theme.of(context).textTheme.titleMedium
                                  ?.copyWith(color: AppColors.primary),
                            ),
                            if (property.listingType == 'rent')
                              Text(
                                'per month',
                                style: Theme.of(context).textTheme.bodySmall
                                    ?.copyWith(color: AppColors.secondary),
                              ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(flex: 6, child: _buildContactOwner(property)),
                    ],
                  ),
                ),
              ),
      ),
    );
  }
}
