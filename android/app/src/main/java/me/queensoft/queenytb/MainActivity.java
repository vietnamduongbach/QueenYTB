package me.queensoft.queenytb;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkInfo;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.BaseAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.TextView;

import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.MergingMediaSource;
import androidx.media3.exoplayer.source.ProgressiveMediaSource;
import androidx.media3.ui.PlayerView;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends AppCompatActivity {
    private final ApiClient api = new ApiClient();
    private final ExecutorService io = Executors.newCachedThreadPool();
    private final Handler main = new Handler(Looper.getMainLooper());
    private final List<ApiClient.VideoItem> results = new ArrayList<ApiClient.VideoItem>();

    private LinearLayout searchPane;
    private LinearLayout playerPane;
    private EditText queryInput;
    private TextView healthText;
    private TextView searchStatus;
    private TextView videoTitle;
    private TextView playerStatus;
    private ListView resultList;
    private PlayerView playerView;
    private ResultAdapter adapter;
    private ExoPlayer player;
    private ConnectivityManager.NetworkCallback networkCallback;
    private BroadcastReceiver networkReceiver;

    private String currentVideoId = "";
    private long savedPosition = 0;
    private int refreshCount = 0;
    private boolean opening = false;
    private boolean networkLost = false;
    private boolean fullscreen = false;
    private long lastPosition = 0;
    private long lastMoveAt = 0;
    private final Runnable stallWatch = new Runnable() {
        @Override public void run() {
            if (player == null || currentVideoId.isEmpty() || opening) {
                main.postDelayed(this, 1000);
                return;
            }
            long position = player.getCurrentPosition();
            if (!player.isPlaying()) {
                lastPosition = position;
                lastMoveAt = System.currentTimeMillis();
            } else if (Math.abs(position - lastPosition) > 250) {
                lastPosition = position;
                lastMoveAt = System.currentTimeMillis();
            } else if (System.currentTimeMillis() - lastMoveAt >= 8000) {
                refreshPlayback("Đang làm mới luồng…");
            }
            main.postDelayed(this, 1000);
        }
    };

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
        searchPane = findViewById(R.id.searchPane);
        playerPane = findViewById(R.id.playerPane);
        queryInput = findViewById(R.id.queryInput);
        healthText = findViewById(R.id.healthText);
        searchStatus = findViewById(R.id.searchStatus);
        videoTitle = findViewById(R.id.videoTitle);
        playerStatus = findViewById(R.id.playerStatus);
        resultList = findViewById(R.id.resultList);
        playerView = findViewById(R.id.playerView);
        adapter = new ResultAdapter();
        resultList.setAdapter(adapter);
        resultList.setOnItemClickListener((parent, view, position, id) -> openVideo(results.get(position)));

        findViewById(R.id.searchButton).setOnClickListener(v -> runSearch());
        findViewById(R.id.backButton).setOnClickListener(v -> closePlayer());
        queryInput.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_SEARCH || (event != null && event.getKeyCode() == KeyEvent.KEYCODE_ENTER)) {
                runSearch();
                return true;
            }
            return false;
        });

        player = new ExoPlayer.Builder(this).build();
        playerView.setPlayer(player);
        playerView.setFullscreenButtonClickListener(isFullscreen -> setFullscreen(isFullscreen));
        player.addListener(new Player.Listener() {
            @Override public void onPlayerError(PlaybackException error) {
                refreshPlayback("Đang làm mới luồng…");
            }
        });

        if (savedInstanceState != null) {
            currentVideoId = savedInstanceState.getString("videoId", "");
            savedPosition = savedInstanceState.getLong("position", 0);
            queryInput.setText(savedInstanceState.getString("query", ""));
        }

        checkHealth();
        watchNetwork();
        main.post(stallWatch);
        if (!currentVideoId.isEmpty()) {
            openVideo(new ApiClient.VideoItem(currentVideoId, "Đang mở lại…", "", "", ""));
        } else {
            applyLaunchQuery(getIntent());
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        applyLaunchQuery(intent);
    }

    private void applyLaunchQuery(Intent intent) {
        if (intent == null) return;
        String query = intent.getStringExtra("query");
        if (query == null || query.trim().isEmpty()) return;
        queryInput.setText(query.trim());
        runSearch();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        outState.putString("videoId", currentVideoId);
        outState.putLong("position", player == null ? savedPosition : player.getCurrentPosition());
        outState.putString("query", queryInput.getText().toString());
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (playerView != null) playerView.onResume();
        if (player != null && !currentVideoId.isEmpty()) {
            if (savedPosition > 250) player.seekTo(savedPosition);
            player.play();
        }
    }

    @Override
    protected void onStop() {
        if (player != null) {
            savedPosition = player.getCurrentPosition();
            player.pause();
        }
        if (playerView != null) playerView.onPause();
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        main.removeCallbacks(stallWatch);
        if (networkCallback != null) {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
            if (cm != null) cm.unregisterNetworkCallback(networkCallback);
        }
        if (networkReceiver != null) unregisterReceiver(networkReceiver);
        if (player != null) player.release();
        io.shutdownNow();
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (fullscreen) {
            setFullscreen(false);
            return;
        }
        if (playerPane.getVisibility() == View.VISIBLE) {
            closePlayer();
            return;
        }
        super.onBackPressed();
    }

    private void checkHealth() {
        io.execute(() -> {
            try {
                api.health();
                main.post(() -> healthText.setText("Sẵn sàng tìm và xem video."));
            } catch (Exception error) {
                main.post(() -> healthText.setText("Không kết nối được."));
            }
        });
    }

    private void runSearch() {
        final String query = queryInput.getText().toString().trim();
        if (query.isEmpty()) {
            searchStatus.setText("Vui lòng nhập từ khóa.");
            return;
        }
        searchStatus.setText("Đang tìm…");
        InputMethodManager imm = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
        if (imm != null) imm.hideSoftInputFromWindow(queryInput.getWindowToken(), 0);
        io.execute(() -> {
            try {
                List<ApiClient.VideoItem> items = api.search(query);
                main.post(() -> {
                    results.clear();
                    results.addAll(items);
                    adapter.notifyDataSetChanged();
                    searchStatus.setText(items.size() + " kết quả cho “" + query + "”");
                });
            } catch (Exception error) {
                main.post(() -> searchStatus.setText(error.getMessage() == null ? "Mất mạng." : error.getMessage()));
            }
        });
    }

    private void openVideo(ApiClient.VideoItem item) {
        currentVideoId = item.videoId;
        refreshCount = 0;
        savedPosition = 0;
        searchPane.setVisibility(View.GONE);
        playerPane.setVisibility(View.VISIBLE);
        videoTitle.setText(item.name);
        playerStatus.setText("Đang lấy luồng…");
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        loadAndPlay(0);
    }

    private void closePlayer() {
        currentVideoId = "";
        refreshCount = 0;
        savedPosition = 0;
        if (player != null) {
            player.stop();
            player.clearMediaItems();
        }
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (fullscreen) setFullscreen(false);
        playerPane.setVisibility(View.GONE);
        searchPane.setVisibility(View.VISIBLE);
    }

    private void refreshPlayback(String message) {
        if (currentVideoId.isEmpty() || opening) return;
        if (refreshCount >= 3) {
            playerStatus.setText("Không phát tiếp được. Hãy mở lại video.");
            return;
        }
        refreshCount += 1;
        long position = player == null ? savedPosition : player.getCurrentPosition();
        playerStatus.setText(message);
        loadAndPlay(position);
    }

    private void loadAndPlay(final long resumeAt) {
        if (currentVideoId.isEmpty()) return;
        opening = true;
        final String videoId = currentVideoId;
        io.execute(() -> {
            try {
                ApiClient.StreamPair pair = api.streams(videoId);
                main.post(() -> {
                    if (!videoId.equals(currentVideoId)) return;
                    videoTitle.setText(pair.name);
                    playPair(pair, resumeAt);
                    playerStatus.setText("Đang phát.");
                    opening = false;
                    lastMoveAt = System.currentTimeMillis();
                });
            } catch (Exception error) {
                main.post(() -> {
                    opening = false;
                    playerStatus.setText(error.getMessage() == null ? "Mất mạng." : error.getMessage());
                });
            }
        });
    }

    private void playPair(ApiClient.StreamPair pair, long resumeAt) {
        DefaultHttpDataSource.Factory factory = new DefaultHttpDataSource.Factory()
                .setAllowCrossProtocolRedirects(true)
                .setConnectTimeoutMs(15000)
                .setReadTimeoutMs(15000)
                .setUserAgent("Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36");
        ProgressiveMediaSource.Factory mediaFactory = new ProgressiveMediaSource.Factory(factory);
        MergingMediaSource merged = new MergingMediaSource(
                mediaFactory.createMediaSource(MediaItem.fromUri(pair.videoUrl)),
                mediaFactory.createMediaSource(MediaItem.fromUri(pair.audioUrl))
        );
        player.setMediaSource(merged);
        player.prepare();
        if (resumeAt > 250) player.seekTo(resumeAt);
        player.play();
    }

    private void watchNetwork() {
        ConnectivityManager cm = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
        if (cm == null) return;
        networkCallback = new ConnectivityManager.NetworkCallback() {
            @Override public void onLost(Network network) {
                networkLost = true;
                main.post(() -> {
                    if (!currentVideoId.isEmpty()) playerStatus.setText("Mất mạng.");
                    else healthText.setText("Mất mạng.");
                });
            }

            @Override public void onAvailable(Network network) {
                main.post(() -> {
                    if (!networkLost) {
                        if (currentVideoId.isEmpty()) checkHealth();
                        return;
                    }
                    networkLost = false;
                    if (!currentVideoId.isEmpty()) refreshPlayback("Đang làm mới luồng…");
                    else checkHealth();
                });
            }
        };
        if (Build.VERSION.SDK_INT >= 24) {
            cm.registerDefaultNetworkCallback(networkCallback);
            return;
        }
        networkReceiver = new BroadcastReceiver() {
            @Override public void onReceive(Context context, Intent intent) {
                ConnectivityManager manager = (ConnectivityManager) context.getSystemService(CONNECTIVITY_SERVICE);
                NetworkInfo info = manager == null ? null : manager.getActiveNetworkInfo();
                boolean online = info != null && info.isConnected();
                if (!online) {
                    networkLost = true;
                    if (!currentVideoId.isEmpty()) playerStatus.setText("Mất mạng.");
                    else healthText.setText("Mất mạng.");
                } else if (networkLost && !currentVideoId.isEmpty()) {
                    networkLost = false;
                    refreshPlayback("Đang làm mới luồng…");
                } else {
                    networkLost = false;
                    if (currentVideoId.isEmpty()) checkHealth();
                }
            }
        };
        registerReceiver(networkReceiver, new IntentFilter(ConnectivityManager.CONNECTIVITY_ACTION));
    }

    private final class ResultAdapter extends BaseAdapter {
        @Override public int getCount() { return results.size(); }
        @Override public Object getItem(int position) { return results.get(position); }
        @Override public long getItemId(int position) { return position; }

        @Override
        public View getView(int position, View convertView, android.view.ViewGroup parent) {
            View view = convertView;
            if (view == null) view = getLayoutInflater().inflate(R.layout.item_result, parent, false);
            ApiClient.VideoItem item = results.get(position);
            ((TextView) view.findViewById(R.id.title)).setText(item.name);
            ((TextView) view.findViewById(R.id.meta)).setText((item.uploader + " · " + item.durationText).replaceAll("^ · | · $", ""));
            ImageView thumb = view.findViewById(R.id.thumb);
            thumb.setImageBitmap(null);
            thumb.setTag(item.thumbnailUrl);
            loadThumb(thumb, item.thumbnailUrl);
            return view;
        }
    }

    private void setFullscreen(boolean enabled) {
        fullscreen = enabled;
        int flags = enabled
                ? View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                : View.SYSTEM_UI_FLAG_VISIBLE;
        getWindow().getDecorView().setSystemUiVisibility(flags);
        findViewById(R.id.backButton).setVisibility(enabled ? View.GONE : View.VISIBLE);
        videoTitle.setVisibility(enabled ? View.GONE : View.VISIBLE);
        playerStatus.setVisibility(enabled ? View.GONE : View.VISIBLE);
        playerPane.setPadding(enabled ? 0 : 12, enabled ? 0 : 12, enabled ? 0 : 12, enabled ? 0 : 12);
    }

    private void loadThumb(final ImageView view, final String url) {
        if (url == null || url.isEmpty()) return;
        io.execute(() -> {
            HttpURLConnection conn = null;
            try {
                conn = (HttpURLConnection) new URL(url).openConnection();
                conn.setConnectTimeout(8000);
                conn.setReadTimeout(8000);
                InputStream stream = conn.getInputStream();
                final Bitmap bitmap = BitmapFactory.decodeStream(stream);
                stream.close();
                main.post(() -> {
                    if (url.equals(view.getTag()) && bitmap != null) view.setImageBitmap(bitmap);
                });
            } catch (Exception ignored) {
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }
}
