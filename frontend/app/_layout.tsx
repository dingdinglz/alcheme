import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';

import { AppProvider, useApp } from '@/context/AppContext';
import { useColorScheme } from '@/hooks/use-color-scheme';

function RootLayoutNav() {
  const colorScheme = useColorScheme();
  const { isLoggedIn, profileSynced, hasOnboarded, hasDailySession, hasSeenGuide } = useApp();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    const timer = setTimeout(() => {
      const inAuthGroup = segments[0] === 'auth';
      const inOnboarding = segments[0] === 'onboarding';
      const inVideoSession = segments[0] === 'video-session';
      const inVideoResult = segments[0] === 'video-result';
      const inSuggestionResult = segments[0] === 'suggestion-result';
      const inRitualInteractive = segments[0] === 'ritual-interactive';
      const inLimitedJournal = segments[0] === 'limited-journal';
      const inGuide = segments[0] === 'guide';

      const inSessionFlow = inVideoSession || inVideoResult || inSuggestionResult || inRitualInteractive || inLimitedJournal;

      if (!isLoggedIn) {
        if (!inAuthGroup) router.replace('/auth');
      } else if (!profileSynced) {
        // 等档案/21天从服务端拉取完再决定跳转，避免闪一下档案页
      } else if (!hasOnboarded) {
        if (!inOnboarding) router.replace('/onboarding');
      } else if (!hasDailySession) {
        // 已看过引导页：直接进录制，不再展示 21 天目标
        if (hasSeenGuide) {
          if (!inSessionFlow) router.replace('/video-session');
        } else {
          if (!inGuide && !inSessionFlow) router.replace('/guide');
        }
      } else {
        if (inAuthGroup || inOnboarding || inGuide) router.replace('/(tabs)');
      }
    }, 100);

    return () => clearTimeout(timer);
  }, [isLoggedIn, profileSynced, hasOnboarded, hasDailySession, hasSeenGuide, segments]);

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="auth" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Screen name="guide" options={{ headerShown: false }} />
        <Stack.Screen name="video-session" options={{ headerShown: false }} />
        <Stack.Screen name="video-result" options={{ headerShown: false }} />
        <Stack.Screen name="limited-journal" options={{ headerShown: false }} />
        <Stack.Screen name="suggestion-result" options={{ headerShown: false }} />
        <Stack.Screen name="ritual-interactive" options={{ headerShown: false }} />
        <Stack.Screen name="moment-detail" options={{ headerShown: false, presentation: 'card' }} />
        <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal' }} />
      </Stack>
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AppProvider>
        <RootLayoutNav />
      </AppProvider>
    </GestureHandlerRootView>
  );
}
