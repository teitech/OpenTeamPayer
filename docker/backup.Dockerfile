FROM postgres:17-alpine
RUN apk add --no-cache age tzdata
COPY backup.sh restore-inside.sh /usr/local/bin/
RUN chmod 755 /usr/local/bin/backup.sh /usr/local/bin/restore-inside.sh
ENTRYPOINT []
CMD ["backup.sh", "loop"]
