# Rendered by edge.py. Placeholders: @PORT@ @ORIGIN@ @TTL@ @LOCK@ @STALE@ @CACHE_DIR@ @PIDLOG@
worker_processes 1;
pid @PIDLOG@/nginx.pid;
error_log @PIDLOG@/error.log warn;
events { worker_connections 1024; }

http {
    access_log off;
    proxy_cache_path @CACHE_DIR@ levels=1:2 keys_zone=edge:1m max_size=10m inactive=1m use_temp_path=off;

    server {
        listen 127.0.0.1:@PORT@;

        location /product/ {
            proxy_pass http://@ORIGIN@;
            proxy_cache edge;
            proxy_cache_key "$scheme$request_uri";      # the URL is the cache key
            proxy_cache_valid 200 @TTL@s;               # short TTL so expiry is testable
            @LOCK@
            @STALE@
            proxy_connect_timeout 1s;
            add_header X-Cache-Status $upstream_cache_status always;
        }
    }
}
