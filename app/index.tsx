import React, {
  useState,
  useRef,
  useCallback,
  useEffect,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Alert,
  Platform,
  KeyboardAvoidingView,
  Animated,
  StatusBar,
  ActivityIndicator,
  Dimensions,
  ScrollView,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library';
import * as FileSystem from 'expo-file-system/legacy';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';

import ImageCard, { ImageItem } from '../components/ImageCard';
import ImageProcessor, { ImageProcessorHandle } from '../components/ImageProcessor';
import { formatTimestamp, addMinutesToTimestamp, getDateFolder } from '../utils/dateUtils';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const MAX_IMAGES = 50;

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const [images, setImages] = useState<ImageItem[]>([]);
  const [lastTimestamp, setLastTimestamp] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [successMsg, setSuccessMsg] = useState('');

  const processorRef = useRef<ImageProcessorHandle>(null);
  const progressAnim = useRef(new Animated.Value(0)).current;
  const successAnim = useRef(new Animated.Value(0)).current;
  const flatListRef = useRef<FlatList<ImageItem>>(null);

  // Animate progress bar width
  useEffect(() => {
    Animated.timing(progressAnim, {
      toValue: progress,
      duration: 280,
      useNativeDriver: false,
    }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progress]);

  // Show/hide success banner
  useEffect(() => {
    if (successMsg) {
      successAnim.setValue(0);
      Animated.sequence([
        Animated.timing(successAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
        Animated.delay(2800),
        Animated.timing(successAnim, { toValue: 0, duration: 300, useNativeDriver: true }),
      ]).start(() => setSuccessMsg(''));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [successMsg]);

  const requestPickerPermission = async (): Promise<boolean> => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Permission Required',
        'Please allow access to your photo library to use Timestampit.',
        [{ text: 'OK' }],
      );
      return false;
    }
    return true;
  };

  const pickImages = useCallback(async () => {
    try {
      const ok = await requestPickerPermission();
      if (!ok) return;

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: MAX_IMAGES,
        quality: 1,
        exif: false,
      });

      if (result.canceled) return;

      const now = new Date();
      const newItems: ImageItem[] = result.assets.map((asset, i) => ({
        id: `${Date.now()}_${i}_${Math.random().toString(36).slice(2)}`,
        uri: asset.uri,
        fileName: asset.fileName ?? `photo_${i + 1}.jpg`,
        timestamp: formatTimestamp(new Date(now.getTime() + i * 60000)),
        width: asset.width ?? 0,
        height: asset.height ?? 0,
      }));

      setImages(prev => [...prev, ...newItems].slice(0, MAX_IMAGES));
    } catch {
      Alert.alert('Error', 'Failed to open photo library.');
    }
  }, []);

  const handleTimestampChange = useCallback((id: string, value: string) => {
    setImages(prev => prev.map(img => (img.id === id ? { ...img, timestamp: value } : img)));
  }, []);

  const handlePasteLast = useCallback(
    (id: string) => {
      if (!lastTimestamp) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      setImages(prev =>
        prev.map(img => (img.id === id ? { ...img, timestamp: lastTimestamp } : img)),
      );
    },
    [lastTimestamp],
  );

  const handleRemove = useCallback((id: string) => {
    setImages(prev => prev.filter(img => img.id !== id));
  }, []);

  const handlePreview = useCallback((item: ImageItem) => {
    router.push({
      pathname: '/preview',
      params: {
        uri: item.uri,
        timestamp: item.timestamp,
        fileName: item.fileName,
        width: String(item.width),
        height: String(item.height),
      },
    });
  }, []);

  const handleAutoFill = useCallback(() => {
    const now = formatTimestamp(new Date());
    setImages(prev => prev.map(img => ({ ...img, timestamp: now })));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  }, []);

  const handleAutoIncrement = useCallback(() => {
    const base = formatTimestamp(new Date());
    setImages(prev =>
      prev.map((img, i) => ({
        ...img,
        timestamp: addMinutesToTimestamp(base, i),
      })),
    );
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  }, []);

  const handleApply = useCallback(async () => {
    if (images.length === 0) {
      Alert.alert('No Photos', 'Please select photos first.');
      return;
    }

    const emptyTs = images.filter(img => !img.timestamp.trim());
    if (emptyTs.length > 0) {
      Alert.alert(
        'Missing Timestamps',
        `${emptyTs.length} photo${emptyTs.length > 1 ? 's have' : ' has'} no timestamp.\nUse Auto-Fill or Auto +1min to set timestamps.`,
      );
      return;
    }

    let mediaStatus: string;
    try {
      const { status } = await MediaLibrary.requestPermissionsAsync();
      mediaStatus = status;
    } catch {
      Alert.alert('Permission Error', 'Failed to request media library permission. Please try again.');
      return;
    }

    if (mediaStatus !== 'granted') {
      Alert.alert('Permission Required', 'Please allow Timestampit to save photos to your library.');
      return;
    }

    if (!processorRef.current?.isReady()) {
      Alert.alert('Not Ready', 'Image processor is still initializing. Please wait a moment and try again.');
      return;
    }

    setIsProcessing(true);
    setProgress(0);

    const dateFolder = getDateFolder();
    const albumName = `TimestampedPhotos_${dateFolder}`;
    let savedCount = 0;

    try {
      for (let i = 0; i < images.length; i++) {
        const item = images[i];

        let base64: string;
        try {
          base64 = await FileSystem.readAsStringAsync(item.uri, {
            encoding: FileSystem.EncodingType.Base64,
          });
        } catch {
          setProgress((i + 1) / images.length);
          continue;
        }

        let resultDataUrl: string;
        try {
          resultDataUrl = await processorRef.current!.processImage(base64, item.timestamp);
        } catch {
          setProgress((i + 1) / images.length);
          continue;
        }

        const base64Result = resultDataUrl.replace(/^data:image\/[^;]+;base64,/, '');
        const cacheBase = FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? '';
        const tempPath = `${cacheBase}ts_${i + 1}_${Date.now()}.jpg`;

        try {
          await FileSystem.writeAsStringAsync(tempPath, base64Result, {
            encoding: FileSystem.EncodingType.Base64,
          });
        } catch {
          setProgress((i + 1) / images.length);
          continue;
        }

        try {
          const asset = await MediaLibrary.createAssetAsync(tempPath);
          const album = await MediaLibrary.getAlbumAsync(albumName);
          if (!album) {
            await MediaLibrary.createAlbumAsync(albumName, asset, false);
          } else {
            await MediaLibrary.addAssetsToAlbumAsync([asset], album, false);
          }
          savedCount++;
          setLastTimestamp(item.timestamp);
        } catch {
          savedCount++;
        }

        try {
          await FileSystem.deleteAsync(tempPath, { idempotent: true });
        } catch {
          // ignore cleanup error
        }

        setProgress((i + 1) / images.length);
      }

      try {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {
        // ignore haptics error
      }
      setSuccessMsg(`✓ ${savedCount} photo${savedCount !== 1 ? 's' : ''} saved to "${albumName}"`);
      setImages([]);
    } catch {
      Alert.alert('Error', 'An error occurred during processing. Please try again.');
    } finally {
      setIsProcessing(false);
      setProgress(0);
    }
  }, [images]);

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, SCREEN_WIDTH],
  });

  const footerHeight = 78 + insets.bottom;

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="#121212" />

      {/* Thin progress bar at top */}
      {isProcessing && (
        <Animated.View style={[styles.progressBar, { width: progressWidth }]} />
      )}

      {/* Success banner */}
      {!!successMsg && (
        <Animated.View
          style={[styles.successBanner, { top: insets.top + 8, opacity: successAnim }]}
        >
          <Text style={styles.successText}>{successMsg}</Text>
        </Animated.View>
      )}

      {/* Header */}
      <SafeAreaView edges={['top']} style={styles.headerSafe}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text style={styles.headerTitle}>TIMESTAMPIT</Text>
            {images.length > 0 && (
              <View style={styles.countBadge}>
                <Text style={styles.countText}>{images.length}</Text>
              </View>
            )}
          </View>
          <TouchableOpacity
            style={styles.addBtn}
            onPress={pickImages}
            disabled={isProcessing}
          >
            <Text style={styles.addBtnText}>
              {images.length === 0 ? '+ Add Photos' : '+ More'}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      {/* Content + Footer wrapped in KeyboardAvoidingView */}
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
        {images.length === 0 ? (
          <ScrollView
            contentContainerStyle={styles.emptyContainer}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.emptyInner}>
              <Text style={styles.emptyIcon}>📷</Text>
              <Text style={styles.emptyTitle}>No Photos Selected</Text>
              <Text style={styles.emptySubtitle}>
                Select up to {MAX_IMAGES} images from your gallery to add timestamps
              </Text>
              <TouchableOpacity style={styles.selectBtn} onPress={pickImages}>
                <Text style={styles.selectBtnText}>Select Photos</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        ) : (
          <FlatList
            ref={flatListRef}
            data={images}
            keyExtractor={item => item.id}
            renderItem={({ item, index }) => (
              <ImageCard
                item={item}
                index={index}
                onTimestampChange={handleTimestampChange}
                onPasteLast={handlePasteLast}
                onRemove={handleRemove}
                onPreview={handlePreview}
                canPaste={!!lastTimestamp}
              />
            )}
            contentContainerStyle={{ paddingTop: 16, paddingBottom: footerHeight + 8 }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={
              <Text style={styles.listHeader}>
                {images.length} photo{images.length !== 1 ? 's' : ''} ready
              </Text>
            }
          />
        )}

        {/* Sticky Footer */}
        {images.length > 0 && (
          <View style={[styles.footer, { paddingBottom: insets.bottom + 10, height: footerHeight }]}>
            <TouchableOpacity
              style={styles.footerSecBtn}
              onPress={handleAutoFill}
              disabled={isProcessing}
            >
              <Text style={styles.footerSecText}>Auto-Fill</Text>
              <Text style={styles.footerSecSub}>Current Time</Text>
            </TouchableOpacity>

            <View style={styles.footerDivider} />

            <TouchableOpacity
              style={styles.footerSecBtn}
              onPress={handleAutoIncrement}
              disabled={isProcessing}
            >
              <Text style={styles.footerSecText}>Auto +1min</Text>
              <Text style={styles.footerSecSub}>Sequential</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.applyBtn, isProcessing && styles.applyBtnDisabled]}
              onPress={handleApply}
              disabled={isProcessing}
            >
              {isProcessing ? (
                <View style={styles.applyInner}>
                  <ActivityIndicator color="#FFF" size="small" />
                  <Text style={styles.applyBtnText}>{Math.round(progress * 100)}%</Text>
                </View>
              ) : (
                <Text style={styles.applyBtnText}>Apply ›</Text>
              )}
            </TouchableOpacity>
          </View>
        )}
      </KeyboardAvoidingView>

      {/* Hidden WebView image processor */}
      <ImageProcessor ref={processorRef} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#121212',
  },
  flex: {
    flex: 1,
  },
  progressBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    height: 3,
    backgroundColor: '#007AFF',
    zIndex: 100,
  },
  successBanner: {
    position: 'absolute',
    left: 16,
    right: 16,
    backgroundColor: '#112211',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: '#2E6B2E',
    zIndex: 99,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.6,
    shadowRadius: 10,
    elevation: 12,
  },
  successText: {
    color: '#4CD964',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  headerSafe: {
    backgroundColor: '#121212',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1F1F1F',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 3,
  },
  countBadge: {
    backgroundColor: '#007AFF',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    minWidth: 24,
    alignItems: 'center',
  },
  countText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
  addBtn: {
    backgroundColor: '#1A1A1A',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#007AFF55',
  },
  addBtnText: {
    color: '#007AFF',
    fontSize: 13,
    fontWeight: '600',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    minHeight: 440,
  },
  emptyInner: {
    alignItems: 'center',
    gap: 12,
  },
  emptyIcon: {
    fontSize: 72,
    marginBottom: 8,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptySubtitle: {
    color: '#777',
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
  },
  selectBtn: {
    marginTop: 16,
    backgroundColor: '#007AFF',
    paddingHorizontal: 36,
    paddingVertical: 16,
    borderRadius: 30,
    shadowColor: '#007AFF',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 14,
    elevation: 8,
  },
  selectBtnText: {
    color: '#FFF',
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  listHeader: {
    color: '#555',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginHorizontal: 20,
    marginBottom: 12,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 12,
    backgroundColor: '#161616',
    borderTopWidth: 1,
    borderTopColor: '#252525',
    gap: 8,
  },
  footerDivider: {
    width: 1,
    height: 36,
    backgroundColor: '#2A2A2A',
  },
  footerSecBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#1C1C1C',
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  footerSecText: {
    color: '#D0D0D0',
    fontSize: 12,
    fontWeight: '700',
  },
  footerSecSub: {
    color: '#555',
    fontSize: 10,
    marginTop: 2,
  },
  applyBtn: {
    flex: 1.5,
    backgroundColor: '#007AFF',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#007AFF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 8,
  },
  applyBtnDisabled: {
    backgroundColor: '#003a7a',
    shadowOpacity: 0.15,
  },
  applyInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  applyBtnText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
});
