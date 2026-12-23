package me.queensoft.queenytb;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

final class ApiClient {
    static final String BASE = "https://youtubeapi.queensoft.me";
    private static final Set<String> RETRY_CODES = new HashSet<String>(Arrays.asList(
            "PROXY_TIMEOUT", "PROXY_CONNECTION", "PROXY_UNAVAILABLE", "STREAM_TIMEOUT", "STREAM_LOOKUP_FAILED"
    ));

    static final class ApiException extends Exception {
        final int status;
        final String code;

        ApiException(String message, int status, String code) {
            super(message);
            this.status = status;
            this.code = code == null ? "" : code;
        }
    }

    static final class VideoItem {
        final String videoId;
        final String name;
        final String uploader;
        final String durationText;
        final String thumbnailUrl;

        VideoItem(String videoId, String name, String uploader, String durationText, String thumbnailUrl) {
            this.videoId = videoId;
            this.name = name;
            this.uploader = uploader;
            this.durationText = durationText;
            this.thumbnailUrl = thumbnailUrl;
        }
    }

    static final class StreamPair {
        final String name;
        final String uploader;
        final String quality;
        final String videoUrl;
        final String audioUrl;
        final int duration;

        StreamPair(String name, String uploader, String quality, String videoUrl, String audioUrl, int duration) {
            this.name = name;
            this.uploader = uploader;
            this.quality = quality;
            this.videoUrl = videoUrl;
            this.audioUrl = audioUrl;
            this.duration = duration;
        }
    }

    JSONObject health() throws Exception {
        return get("/api/health", 8000);
    }

    List<VideoItem> search(String query) throws Exception {
        JSONObject data = get("/api/search?q=" + URLEncoder.encode(query, "UTF-8"), 15000);
        JSONArray items = data.optJSONArray("relatedItems");
        List<VideoItem> out = new ArrayList<VideoItem>();
        if (items == null) return out;
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.getJSONObject(i);
            out.add(new VideoItem(
                    item.optString("videoId"),
                    item.optString("name"),
                    item.optString("uploaderName"),
                    item.optString("durationText"),
                    item.optString("thumbnailUrl")
            ));
        }
        return out;
    }

    StreamPair streams(String videoId) throws Exception {
        JSONObject data = get("/api/streams/" + videoId, 20000);
        JSONObject selected = data.optJSONObject("selected");
        if (selected == null) throw new ApiException("Chưa đủ luồng hình và tiếng.", 200, "");
        JSONObject video = selected.optJSONObject("videoStream");
        JSONObject audio = selected.optJSONObject("audioStream");
        String videoUrl = video == null ? "" : video.optString("url");
        String audioUrl = audio == null ? "" : audio.optString("url");
        if (videoUrl.isEmpty() || audioUrl.isEmpty()) {
            throw new ApiException("Chưa đủ luồng hình và tiếng.", 200, "");
        }
        return new StreamPair(
                data.optString("name"),
                data.optString("uploaderName"),
                selected.optString("quality"),
                videoUrl,
                audioUrl,
                data.optInt("duration")
        );
    }

    private JSONObject get(String path, int timeoutMs) throws Exception {
        ApiException last = new ApiException("Không kết nối được.", 0, "PROXY_CONNECTION");
        for (int attempt = 0; attempt < 3; attempt++) {
            HttpURLConnection conn = null;
            try {
                conn = (HttpURLConnection) new URL(BASE + path).openConnection();
                conn.setConnectTimeout(timeoutMs);
                conn.setReadTimeout(timeoutMs);
                conn.setRequestMethod("GET");
                conn.setRequestProperty("Accept", "application/json");
                int status = conn.getResponseCode();
                String body = read(status >= 400 ? conn.getErrorStream() : conn.getInputStream());
                JSONObject json = body.isEmpty() ? new JSONObject() : new JSONObject(body);
                if (status >= 200 && status < 300) return json;
                String message = json.optString("error", "HTTP " + status);
                String code = json.optString("code", "");
                ApiException error = new ApiException(message, status, code);
                if (status == 400 || status == 404) throw error;
                if (status != 503 || (!code.isEmpty() && !RETRY_CODES.contains(code))) throw error;
                last = error;
            } catch (ApiException error) {
                if (error.status == 400 || error.status == 404) throw error;
                if (error.status != 0 && error.status != 503) throw error;
                last = error;
            } catch (Exception error) {
                last = new ApiException(error.getMessage() == null ? "Mất mạng." : error.getMessage(), 0, "PROXY_CONNECTION");
            } finally {
                if (conn != null) conn.disconnect();
            }
            if (attempt < 2) Thread.sleep(attempt == 0 ? 1000 : 2000);
        }
        throw last;
    }

    private static String read(InputStream stream) throws Exception {
        if (stream == null) return "";
        BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8));
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = reader.readLine()) != null) out.append(line);
        reader.close();
        return out.toString();
    }
}
