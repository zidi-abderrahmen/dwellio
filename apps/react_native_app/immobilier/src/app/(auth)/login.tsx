import React, { useState } from 'react';
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { HelperText, TextInput } from 'react-native-paper';

import { Validators } from '../../core/validators';
import { getFriendlyAuthErrorMessage } from '../../core/auth-errors';
import { signIn } from '../../services/authService';
import { theme, spacing, radius } from '../../theme';

import {
  AuthCard,
  AuthHeader,
  AuthScaffold,
  AuthSubmitButton,
  AuthSwitchPrompt,
} from '../../components/auth/AuthFormWidgets';

const colors = theme.colors;

type FormErrors = {
  email?: string;
  password?: string;
};

export default function LoginScreen() {
  const router = useRouter();

  const params = useLocalSearchParams<{ from?: string | string[] }>();
  const from = Array.isArray(params.from) ? params.from[0] : params.from;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [obscure, setObscure] = useState(true);
  const [loading, setLoading] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});

  const close = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const submit = async () => {
    const emailError = Validators.email(email.trim()) ?? undefined;
    const passwordError = Validators.password(password) ?? undefined;

    setErrors({
      email: emailError,
      password: passwordError,
    });

    if (emailError || passwordError) return;

    Keyboard.dismiss();
    setLoading(true);

    try {
      await signIn(email.trim(), password);
    } catch (error) {
      setSnackbarMessage(getFriendlyAuthErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailChange = (value: string) => {
    setEmail(value);

    if (errors.email) {
      setErrors(previous => ({
        ...previous,
        email: undefined,
      }));
    }
  };

  const handlePasswordChange = (value: string) => {
    setPassword(value);

    if (errors.password) {
      setErrors(previous => ({
        ...previous,
        password: undefined,
      }));
    }
  };

  return (
    <AuthScaffold
      leadingIcon="arrow-left"
      onLeadingPress={close}
      leadingDisabled={loading}
      snackbarMessage={snackbarMessage}
      onDismissSnackbar={() => setSnackbarMessage('')}
    >
      <View style={styles.page}>
        <AuthHeader
          title="Welcome home."
          subtitle="Sign in to save homes and continue your conversations."
        />

        <AuthCard>
          <View style={styles.form}>
            <View>
              <TextInput
                mode="outlined"
                label="Email address"
                placeholder="name@example.com"
                value={email}
                onChangeText={handleEmailChange}
                keyboardType="email-address"
                textContentType="emailAddress"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                error={Boolean(errors.email)}
                theme={theme}
                style={styles.input}
                outlineStyle={styles.inputOutline}
                accessibilityLabel="Email address"
                accessibilityHint="Enter the email address for your account"
              />
              <HelperText
                type="error"
                visible={Boolean(errors.email)}
                theme={theme}
              >
                {errors.email}
              </HelperText>
            </View>

            <View>
              <TextInput
                mode="outlined"
                label="Password"
                placeholder="Enter your password"
                value={password}
                onChangeText={handlePasswordChange}
                secureTextEntry={obscure}
                textContentType="password"
                autoComplete="current-password"
                autoCapitalize="none"
                returnKeyType="done"
                onSubmitEditing={() => void submit()}
                right={
                  <TextInput.Icon
                    icon={obscure ? 'eye-outline' : 'eye-off-outline'}
                    onPress={() => setObscure(previous => !previous)}
                    accessibilityLabel={
                      obscure ? 'Show password' : 'Hide password'
                    }
                  />
                }
                error={Boolean(errors.password)}
                theme={theme}
                style={styles.input}
                outlineStyle={styles.inputOutline}
                accessibilityLabel="Password"
                accessibilityHint="Enter your account password"
              />
              <HelperText
                type="error"
                visible={Boolean(errors.password)}
                theme={theme}
              >
                {errors.password}
              </HelperText>
            </View>

            <AuthSubmitButton
              label="Sign in"
              loading={loading}
              onPress={() => void submit()}
            />

            <Text style={styles.reassurance}>
              Your account details are protected.
            </Text>
          </View>
        </AuthCard>

        <View style={styles.footer}>
          <AuthSwitchPrompt
            prompt="New to DWELLIO?"
            actionLabel="Create an account"
            disabled={loading}
            onPress={() =>
              router.replace({
                pathname: '/register' as never,
                params: from ? { from } : {},
              })
            }
          />

          <Pressable
            onPress={() => router.replace('/')}
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel="Continue exploring without signing in"
            style={styles.guestAction}
          >
            <Text style={styles.guestActionText}>Continue exploring</Text>
          </Pressable>
        </View>
      </View>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  page: {
    paddingBottom: spacing.xl,
  },
  form: {
    gap: spacing.sm,
  },
  input: {
    minHeight: 56,
    backgroundColor: colors.surface,
    fontSize: 16,
  },
  inputOutline: {
    borderRadius: radius.md,
  },
  reassurance: {
    color: colors.secondary,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  footer: {
    alignItems: 'center',
    marginTop: spacing.lg,
  },
  guestAction: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    marginTop: spacing.xs,
  },
  guestActionText: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: '600',
  },
});
