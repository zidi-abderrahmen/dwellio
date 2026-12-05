import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:immobilier/providers/profile_providers.dart';
import 'package:immobilier/services/profile_service.dart';

import '../../core/router.dart';
import '../../core/theme.dart';
import '../../providers/auth_providers.dart';
import '../../services/auth_service.dart';
import '../../widgets/auth_form_widgets.dart';

class ProfileScreen extends ConsumerStatefulWidget {
  const ProfileScreen({super.key});

  @override
  ConsumerState<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends ConsumerState<ProfileScreen> {
  final _formKey = GlobalKey<FormState>();
  final _fullNameController = TextEditingController();
  final _phoneController = TextEditingController();
  final _bioController = TextEditingController();
  final _passwordController = TextEditingController();
  final _picker = ImagePicker();

  bool _loading = true;
  bool _saving = false;
  bool _isEditing = false;
  bool _obscurePassword = true;

  String? _email;
  String? _avatarUrl;
  String? _loadError;
  bool _emailVerified = false;
  bool _phoneVerified = false;
  DateTime? _memberSince;

  /// Image chosen from the phone gallery, not uploaded yet.
  XFile? _pickedImage;
  Uint8List? _pickedImageBytes;

  // Last saved values, shown in view mode and restored on cancel.
  String _savedFullName = '';
  String _savedPhone = '';
  String _savedBio = '';

  @override
  void initState() {
    super.initState();
    _loadProfile();
  }

  @override
  void dispose() {
    _fullNameController.dispose();
    _phoneController.dispose();
    _bioController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  // -----------------------------------------------
  // Data
  // -----------------------------------------------

  Future<void> _loadProfile() async {
    setState(() {
      _loading = true;
      _loadError = null;
    });

    final authService = ref.read(authServiceProvider);
    final user = authService.currentUser;
    _email = user?.email;
    _emailVerified = user?.emailConfirmedAt != null;
    _memberSince = user == null ? null : DateTime.tryParse(user.createdAt);

    try {
      final profile = await ref.read(profileServiceProvider).getMyProfile();

      if (!mounted) return;

      setState(() {
        _savedFullName = profile.fullName;
        _savedPhone = profile.phone ?? '';
        _savedBio = profile.bio ?? '';
        _avatarUrl = profile.avatarUrl;
        _resetControllers();
      });
    } on ProfileFailure catch (e) {
      _loadError = e.message;
    } finally {
      if (mounted) {
        setState(() {
          _loading = false;
          _phoneVerified =
              user?.phoneConfirmedAt != null &&
              _normalizedPhone(user?.phone) != null &&
              _normalizedPhone(user?.phone) == _normalizedPhone(_savedPhone);
        });
      }
    }
  }

  String? _normalizedPhone(String? phone) {
    final digits = phone?.replaceAll(RegExp(r'\D'), '');
    return digits == null || digits.isEmpty ? null : digits;
  }

  void _resetControllers() {
    _fullNameController.text = _savedFullName;
    _phoneController.text = _savedPhone;
    _bioController.text = _savedBio;
    _passwordController.clear();
  }

  // -----------------------------------------------
  // Actions
  // -----------------------------------------------

  void _showMessage(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message)));
  }

  void _startEditing() {
    setState(() => _isEditing = true);
  }

  void _cancelEditing() {
    FocusScope.of(context).unfocus();
    setState(() {
      _resetControllers();
      _pickedImage = null;
      _pickedImageBytes = null;
      _obscurePassword = true;
      _isEditing = false;
    });
  }

  Future<void> _pickAvatar() async {
    try {
      final picked = await _picker.pickImage(
        source: ImageSource.gallery,
        maxWidth: 1024,
        maxHeight: 1024,
        imageQuality: 85,
      );

      if (picked == null || !mounted) return;

      final bytes = await picked.readAsBytes();
      if (bytes.isEmpty) {
        _showMessage('The selected photo could not be read.');
        return;
      }

      setState(() {
        _pickedImage = picked;
        _pickedImageBytes = bytes;
      });
    } on PlatformException {
      _showMessage('Could not open your gallery.');
    }
  }

  Future<void> _saveProfile() async {
    if (!_formKey.currentState!.validate()) return;

    FocusScope.of(context).unfocus();
    setState(() => _saving = true);

    final newPassword = _passwordController.text;

    try {
      // Upload the new avatar first, if one was picked.
      var avatarUrl = _avatarUrl ?? '';
      final image = _pickedImage;
      if (image != null) {
        final imageBytes = _pickedImageBytes;
        if (imageBytes == null || imageBytes.isEmpty) {
          throw const ProfileFailure(
            'The selected photo could not be read. Please choose it again.',
          );
        }

        avatarUrl = await ref
            .read(profileServiceProvider)
            .uploadAvatar(fileName: image.name, bytes: imageBytes);
      }

      // Update profile information in public.profiles.
      final savedProfile = await ref
          .read(profileServiceProvider)
          .updateMyProfile(
            fullName: _fullNameController.text,
            phone: _phoneController.text,
            avatarUrl: avatarUrl,
            bio: _bioController.text,
          );

      // Update the password in Supabase Auth only if provided.
      if (newPassword.isNotEmpty) {
        await ref.read(authServiceProvider).updatePassword(newPassword);
      }

      if (!mounted) return;

      setState(() {
        _savedFullName = savedProfile.fullName;
        _savedPhone = savedProfile.phone ?? '';
        _savedBio = savedProfile.bio ?? '';
        _avatarUrl = savedProfile.avatarUrl;
        final authUser = ref.read(authServiceProvider).currentUser;
        _phoneVerified =
            authUser?.phoneConfirmedAt != null &&
            _normalizedPhone(authUser?.phone) != null &&
            _normalizedPhone(authUser?.phone) == _normalizedPhone(_savedPhone);
        _pickedImage = null;
        _pickedImageBytes = null;
        _passwordController.clear();
        _obscurePassword = true;
        _isEditing = false;
      });

      _showMessage(
        newPassword.isNotEmpty
            ? 'Profile and password updated successfully.'
            : 'Profile updated successfully.',
      );
    } on ProfileFailure catch (e) {
      _showMessage(e.message);
    } on AuthFailure catch (e) {
      _showMessage(e.message);
    } finally {
      if (mounted) {
        setState(() => _saving = false);
      }
    }
  }

  Future<void> _signOut() async {
    final router = GoRouter.of(context);
    final messenger = ScaffoldMessenger.of(context);

    try {
      router.go(AppRoutes.home);
      await ref.read(authServiceProvider).signOut();
    } on AuthFailure catch (e) {
      if (!mounted) return;
      messenger.showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  // -----------------------------------------------
  // Header (avatar, name, email)
  // -----------------------------------------------

  Widget _buildAvatar() {
    final avatarUrl = _avatarUrl;

    final pickedImageBytes = _pickedImageBytes;
    final ImageProvider<Object>? image = pickedImageBytes != null
        ? MemoryImage(pickedImageBytes)
        : (avatarUrl != null && avatarUrl.isNotEmpty
              ? NetworkImage(avatarUrl)
              : null);

    final avatar = Container(
      width: 80,
      height: 80,
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: AppColors.surface,
        shape: BoxShape.circle,
        border: Border.all(width: 1, color: AppColors.outline),
        boxShadow: const [
          BoxShadow(
            color: Color.fromRGBO(0, 0, 0, 0.08),
            offset: Offset(0, 2),
            blurRadius: 4,
          ),
        ],
      ),
      child: CircleAvatar(
        backgroundColor: AppColors.outlineVariant,
        backgroundImage: image,
        onBackgroundImageError: image == null ? null : (_, _) {},
        child: image == null
            ? Text(
                _savedFullName.trim().isEmpty
                    ? '?'
                    : _savedFullName.trim()[0].toUpperCase(),
                style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  color: AppColors.primary,
                  fontWeight: FontWeight.w700,
                ),
              )
            : null,
      ),
    );

    if (!_isEditing) return avatar;

    return Semantics(
      button: true,
      label: 'Change profile photo',
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: _saving ? null : _pickAvatar,
          customBorder: const CircleBorder(),
          child: SizedBox(
            width: 80,
            height: 80,
            child: Stack(
              children: [
                avatar,
                Positioned(
                  right: 0,
                  bottom: 0,
                  child: Container(
                    width: 30,
                    height: 30,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: AppColors.primary,
                      shape: BoxShape.circle,
                      border: Border.all(width: 2, color: AppColors.surface),
                    ),
                    child: const Icon(
                      Icons.photo_camera_outlined,
                      size: 18,
                      color: AppColors.onPrimary,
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

  Widget _buildHeader() {
    final name = _savedFullName.trim().isEmpty
        ? 'Your profile'
        : _savedFullName.trim();

    return Column(
      children: [
        _buildAvatar(),
        const SizedBox(height: 12),
        Text(
          name,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.titleLarge
              ?.copyWith(fontWeight: FontWeight.w700),
        ),
        if (_email != null) ...[
          const SizedBox(height: 4),
          Text(
            _email!,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.bodyMedium
                ?.copyWith(color: AppColors.secondary),
          ),
        ],
      ],
    );
  }

  Widget _buildProfileOverview() {
    final name = _savedFullName.trim().isEmpty
        ? 'Your profile'
        : _savedFullName.trim();

    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(24),
        border: Border.all(color: AppColors.outlineVariant),
      ),
      child: Row(
        children: [
          _buildAvatar(),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  name,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: Theme.of(context).textTheme.titleLarge
                      ?.copyWith(fontWeight: FontWeight.w700),
                ),
                if (_memberSince != null) ...[
                  const SizedBox(height: 5),
                  Text(
                    'Member since ${MaterialLocalizations.of(context).formatMediumDate(_memberSince!)}',
                    style: Theme.of(context).textTheme.bodySmall
                        ?.copyWith(color: AppColors.secondary),
                  ),
                ],
                const SizedBox(height: 10),
                _StatusPill(
                  label: _emailVerified
                      ? 'Email verified'
                      : 'Email not verified',
                  verified: _emailVerified,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  // -----------------------------------------------
  // View mode
  // -----------------------------------------------

  Widget _buildViewContent() {
    const divider = Divider(
      height: 1,
      thickness: 1,
      color: AppColors.outlineVariant,
    );

    return Column(
      children: [
        _InfoRow(
          icon: Icons.email_outlined,
          label: 'Email',
          value: _email ?? '',
        ),
        divider,
        _InfoRow(
          icon: Icons.person_outline,
          label: 'Full name',
          value: _savedFullName,
        ),
        divider,
        _InfoRow(
          icon: Icons.phone_outlined,
          label: 'Phone',
          value: _savedPhone,
        ),
        divider,
        _InfoRow(icon: Icons.edit_note, label: 'Bio', value: _savedBio),
      ],
    );
  }

  Widget _buildProfileProgress() {
    final completed = [
      _savedFullName.trim().isNotEmpty,
      _avatarUrl?.trim().isNotEmpty == true,
      _savedPhone.trim().isNotEmpty,
      _savedBio.trim().isNotEmpty,
    ].where((value) => value).length;

    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: const Color(0xFFEAF3F4),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(
                Icons.auto_awesome_outlined,
                color: AppColors.primary,
                size: 20,
              ),
              const SizedBox(width: 9),
              Expanded(
                child: Text(
                  'Profile details',
                  style: Theme.of(context).textTheme.titleSmall
                      ?.copyWith(fontWeight: FontWeight.w700),
                ),
              ),
              Text(
                '$completed of 4',
                style: Theme.of(context).textTheme.labelLarge
                    ?.copyWith(color: AppColors.primary),
              ),
            ],
          ),
          const SizedBox(height: 12),
          ClipRRect(
            borderRadius: BorderRadius.circular(8),
            child: LinearProgressIndicator(
              value: completed / 4,
              minHeight: 7,
              backgroundColor: AppColors.surface,
              color: AppColors.accent,
            ),
          ),
          const SizedBox(height: 9),
          Text(
            completed == 4
                ? 'Your profile details are complete.'
                : 'A photo and a short bio can help others recognize you.',
            style: Theme.of(context).textTheme.bodySmall
                ?.copyWith(color: AppColors.secondary),
          ),
          if (completed < 4) ...[
            const SizedBox(height: 8),
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: TextButton(
                onPressed: _startEditing,
                child: const Text('Add profile details'),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildSectionHeading(String title, {String? subtitle}) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(2, 24, 2, 10),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: Theme.of(context).textTheme.titleMedium
                ?.copyWith(fontWeight: FontWeight.w700),
          ),
          if (subtitle != null) ...[
            const SizedBox(height: 4),
            Text(
              subtitle,
              style: Theme.of(context).textTheme.bodySmall
                  ?.copyWith(color: AppColors.secondary),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildSurfaceCard({required Widget child}) {
    return Material(
      color: AppColors.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(20),
        side: const BorderSide(color: AppColors.outlineVariant),
      ),
      clipBehavior: Clip.antiAlias,
      child: child,
    );
  }

  Widget _buildVerificationCard() {
    return _buildSurfaceCard(
      child: Column(
        children: [
          _VerificationRow(
            icon: Icons.email_outlined,
            label: 'Email address',
            detail: _email?.trim().isNotEmpty == true
                ? _email!
                : 'No email address available',
            verified: _emailVerified,
          ),
          const Divider(height: 1, indent: 58),
          _VerificationRow(
            icon: Icons.phone_outlined,
            label: 'Contact phone',
            detail: _savedPhone.trim().isEmpty
                ? 'Add a phone number to your profile'
                : _savedPhone.trim(),
            verified: _phoneVerified,
          ),
        ],
      ),
    );
  }

  Widget _buildActivityCard() {
    return _buildSurfaceCard(
      child: Column(
        children: [
          _buildNavigationRow(
            icon: Icons.favorite_border_rounded,
            title: 'Saved homes',
            subtitle: 'Return to properties you have saved',
            onTap: () => context.go(AppRoutes.favorites),
          ),
          const Divider(height: 1, indent: 58),
          _buildNavigationRow(
            icon: Icons.chat_bubble_outline_rounded,
            title: 'Messages',
            subtitle: 'Continue conversations with owners',
            onTap: () => context.go(AppRoutes.chats),
          ),
          const Divider(height: 1, indent: 58),
          _buildNavigationRow(
            icon: Icons.home_work_outlined,
            title: 'My listings',
            subtitle: 'Manage properties you have published',
            onTap: () => context.push(AppRoutes.myListings),
          ),
          const Divider(height: 1, indent: 58),
          _buildNavigationRow(
            icon: Icons.notifications_none_rounded,
            title: 'Notifications',
            subtitle: 'View recent account and property updates',
            onTap: () => context.push(AppRoutes.notifications),
          ),
        ],
      ),
    );
  }

  Widget _buildNavigationRow({
    required IconData icon,
    required String title,
    required String subtitle,
    required VoidCallback onTap,
  }) {
    return ListTile(
      minVerticalPadding: 12,
      leading: Icon(icon, color: AppColors.primary),
      title: Text(title),
      subtitle: Text(subtitle),
      trailing: const Icon(Icons.chevron_right_rounded),
      onTap: onTap,
    );
  }

  Widget _buildSecurityCard() {
    return _buildSurfaceCard(
      child: _buildNavigationRow(
        icon: Icons.lock_outline_rounded,
        title: 'Password and sign-in',
        subtitle: 'Change your password',
        onTap: _startEditing,
      ),
    );
  }

  Future<void> _confirmSignOut() async {
    final shouldSignOut = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Sign out?'),
        content: const Text(
          'You can sign back in to access your saved homes and messages.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Sign out'),
          ),
        ],
      ),
    );
    if (shouldSignOut == true && mounted) await _signOut();
  }

  Widget _buildLoadError() {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(
              Icons.person_off_outlined,
              size: 44,
              color: AppColors.secondary,
            ),
            const SizedBox(height: 16),
            Text(
              'Your profile could not be loaded',
              style: Theme.of(context).textTheme.titleMedium,
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 8),
            Text(
              _loadError ?? 'Please try again.',
              style: Theme.of(context).textTheme.bodyMedium
                  ?.copyWith(color: AppColors.secondary),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 18),
            OutlinedButton.icon(
              onPressed: _loadProfile,
              icon: const Icon(Icons.refresh_rounded),
              label: const Text('Try again'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildLoadingState() {
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Container(
          height: 128,
          decoration: BoxDecoration(
            color: AppColors.surfaceVariant,
            borderRadius: BorderRadius.circular(24),
          ),
        ),
        const SizedBox(height: 16),
        Container(
          height: 105,
          decoration: BoxDecoration(
            color: AppColors.surfaceVariant,
            borderRadius: BorderRadius.circular(20),
          ),
        ),
        const SizedBox(height: 28),
        for (var index = 0; index < 3; index++) ...[
          Container(
            height: 68,
            margin: const EdgeInsets.only(bottom: 10),
            decoration: BoxDecoration(
              color: AppColors.surfaceVariant,
              borderRadius: BorderRadius.circular(16),
            ),
          ),
        ],
      ],
    );
  }

  // -----------------------------------------------
  // Edit mode
  // -----------------------------------------------

  static const TextStyle _helperStyle = TextStyle(
    fontFamily: AppFontConfig.fontFamily,
    fontSize: 12,
    height: 16 / 12,
    letterSpacing: 0.4,
    color: AppColors.secondary,
  );

  Widget _buildEditContent() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // Email: always read-only.
        TextFormField(
          initialValue: _email ?? '',
          readOnly: true,
          style: const TextStyle(
            fontFamily: AppFontConfig.fontFamily,
            fontSize: 16,
            color: AppColors.secondary,
          ),
          decoration:
              authInputDecoration(
                label: 'Email',
                icon: Icons.email_outlined,
                suffixIcon: const Icon(Icons.lock_outline, size: 20),
              ).copyWith(
                fillColor: AppColors.surfaceVariant,
                helperText: 'Email cannot be changed.',
                helperStyle: _helperStyle,
                focusedBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: const BorderSide(color: AppColors.outline),
                ),
              ),
        ),
        const SizedBox(height: 16),
        TextFormField(
          controller: _fullNameController,
          enabled: !_saving,
          textCapitalization: TextCapitalization.words,
          textInputAction: TextInputAction.next,
          autofillHints: const [AutofillHints.name],
          decoration: authInputDecoration(
            label: 'Full name',
            icon: Icons.person_outline,
          ),
          validator: (value) => value == null || value.trim().isEmpty
              ? 'Please enter your full name.'
              : null,
        ),
        const SizedBox(height: 16),
        TextFormField(
          controller: _phoneController,
          enabled: !_saving,
          keyboardType: TextInputType.phone,
          textInputAction: TextInputAction.next,
          autofillHints: const [AutofillHints.telephoneNumber],
          decoration: authInputDecoration(
            label: 'Phone',
            icon: Icons.phone_outlined,
          ),
        ),
        const SizedBox(height: 16),
        TextFormField(
          controller: _bioController,
          enabled: !_saving,
          minLines: 3,
          maxLines: 5,
          textCapitalization: TextCapitalization.sentences,
          decoration: authInputDecoration(
            label: 'Bio',
            icon: Icons.edit_note,
          ).copyWith(alignLabelWithHint: true),
        ),
        const SizedBox(height: 16),
        TextFormField(
          controller: _passwordController,
          enabled: !_saving,
          obscureText: _obscurePassword,
          textInputAction: TextInputAction.done,
          autofillHints: const [AutofillHints.newPassword],
          decoration:
              authInputDecoration(
                label: 'New password (optional)',
                icon: Icons.lock_outline,
                suffixIcon: IconButton(
                  onPressed: () =>
                      setState(() => _obscurePassword = !_obscurePassword),
                  icon: Icon(
                    _obscurePassword
                        ? Icons.visibility_outlined
                        : Icons.visibility_off_outlined,
                  ),
                ),
              ).copyWith(
                helperText: 'Leave blank to keep your current password.',
                helperStyle: _helperStyle,
                helperMaxLines: 2,
              ),
          validator: (value) {
            if (value != null && value.isNotEmpty && value.length < 6) {
              return 'Password must be at least 6 characters.';
            }
            return null;
          },
        ),
      ],
    );
  }

  Widget _buildEditActions() {
    return Row(
      children: [
        Expanded(
          child: OutlinedButton(
            onPressed: _saving ? null : _cancelEditing,
            style: OutlinedButton.styleFrom(
              foregroundColor: AppColors.secondary,
              minimumSize: const Size.fromHeight(48),
              side: const BorderSide(color: AppColors.outline),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
              ),
              textStyle: const TextStyle(
                fontFamily: AppFontConfig.fontFamily,
                fontSize: 16,
                fontWeight: FontWeight.w500,
                height: 24 / 16,
                letterSpacing: 0.15,
              ),
            ),
            child: const Text('Cancel'),
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: AuthSubmitButton(
            label: 'Save changes',
            loading: _saving,
            onPressed: _saveProfile,
          ),
        ),
      ],
    );
  }

  // -----------------------------------------------
  // Screen
  // -----------------------------------------------

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: AppColors.background,
        surfaceTintColor: Colors.transparent,
        foregroundColor: AppColors.onSurface,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        title: Text(
          _isEditing ? 'Edit profile' : 'Profile',
          style: Theme.of(context).textTheme.titleLarge
              ?.copyWith(fontWeight: FontWeight.w700),
        ),
        actions: [
          if (_isEditing)
            TextButton(
              onPressed: _saving ? null : _cancelEditing,
              child: const Text('Cancel'),
            )
          else
            IconButton(
              tooltip: 'Edit profile',
              onPressed: _loading ? null : _startEditing,
              icon: const Icon(Icons.edit_outlined),
            ),
        ],
      ),
      body: SafeArea(
        child: _loading
            ? _buildLoadingState()
            : _loadError != null
            ? _buildLoadError()
            : Form(
                key: _formKey,
                child: ListView(
                  keyboardDismissBehavior:
                      ScrollViewKeyboardDismissBehavior.onDrag,
                  padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
                  children: _isEditing
                      ? [
                          _buildHeader(),
                          const SizedBox(height: 24),
                          _buildSectionHeading(
                            'Personal details',
                            subtitle:
                                'Choose what other people see on your profile.',
                          ),
                          AuthCard(child: _buildEditContent()),
                          const SizedBox(height: 24),
                          _buildEditActions(),
                        ]
                      : [
                          _buildProfileOverview(),
                          const SizedBox(height: 16),
                          _buildProfileProgress(),
                          _buildSectionHeading(
                            'Trust & verification',
                            subtitle: 'Verified contact details help people reach you with confidence.',
                          ),
                          _buildVerificationCard(),
                          _buildSectionHeading('Profile details'),
                          _buildSurfaceCard(child: _buildViewContent()),
                          _buildSectionHeading('Your activity'),
                          _buildActivityCard(),
                          _buildSectionHeading(
                            'Account & security',
                            subtitle: 'Keep your sign-in details up to date.',
                          ),
                          _buildSecurityCard(),
                          const SizedBox(height: 20),
                          OutlinedButton.icon(
                            onPressed: _confirmSignOut,
                            icon: const Icon(Icons.logout_rounded),
                            label: const Text('Sign out'),
                            style: OutlinedButton.styleFrom(
                              foregroundColor: AppColors.error,
                              side: BorderSide(
                                color: AppColors.error.withValues(alpha: 0.35),
                              ),
                              minimumSize: const Size.fromHeight(52),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(16),
                              ),
                            ),
                          ),
                        ],
                ),
              ),
      ),
    );
  }
}

class _StatusPill extends StatelessWidget {
  const _StatusPill({required this.label, required this.verified});

  final String label;
  final bool verified;

  @override
  Widget build(BuildContext context) {
    final foreground = verified
        ? const Color(0xFF245D43)
        : const Color(0xFF765515);
    final background = verified
        ? const Color(0xFFE7F3EA)
        : const Color(0xFFFFF3DB);

    return Semantics(
      label: '$label status',
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
        decoration: BoxDecoration(
          color: background,
          borderRadius: BorderRadius.circular(20),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              verified ? Icons.verified_rounded : Icons.info_outline_rounded,
              size: 14,
              color: foreground,
            ),
            const SizedBox(width: 5),
            Text(
              label,
              style: Theme.of(context).textTheme.labelSmall
                  ?.copyWith(color: foreground, fontWeight: FontWeight.w700),
            ),
          ],
        ),
      ),
    );
  }
}

class _VerificationRow extends StatelessWidget {
  const _VerificationRow({
    required this.icon,
    required this.label,
    required this.detail,
    required this.verified,
  });

  final IconData icon;
  final String label;
  final String detail;
  final bool verified;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      child: Row(
        children: [
          Icon(icon, color: AppColors.secondary),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: Theme.of(context).textTheme.titleSmall
                      ?.copyWith(fontWeight: FontWeight.w600),
                ),
                const SizedBox(height: 3),
                Text(
                  detail,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: Theme.of(context).textTheme.bodySmall
                      ?.copyWith(color: AppColors.secondary),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          _StatusPill(
            label: verified ? 'Verified' : 'Not verified',
            verified: verified,
          ),
        ],
      ),
    );
  }
}

// --------------------------------------------------
// Read-only info row (view mode)
// --------------------------------------------------

class _InfoRow extends StatelessWidget {
  const _InfoRow({
    required this.icon,
    required this.label,
    required this.value,
  });

  final IconData icon;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final hasValue = value.trim().isNotEmpty;

    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 24, color: AppColors.secondary),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: const TextStyle(
                    fontFamily: AppFontConfig.fontFamily,
                    fontSize: 12,
                    fontWeight: FontWeight.w500,
                    height: 16 / 12,
                    letterSpacing: 0.4,
                    color: AppColors.secondary,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  hasValue ? value.trim() : 'Not provided',
                  style: TextStyle(
                    fontFamily: AppFontConfig.fontFamily,
                    fontSize: 16,
                    fontWeight: FontWeight.w400,
                    height: 24 / 16,
                    letterSpacing: 0.15,
                    color: hasValue
                        ? AppColors.onSurface
                        : AppColors.placeholder,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
