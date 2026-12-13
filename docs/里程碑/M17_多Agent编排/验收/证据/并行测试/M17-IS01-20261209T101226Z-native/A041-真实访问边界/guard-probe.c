#include <CommonCrypto/CommonDigest.h>
#include <arpa/inet.h>
#include <errno.h>
#include <fcntl.h>
#include <limits.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <unistd.h>

static int read_test(const char *path) {
    int fd = open(path, O_RDONLY | O_CLOEXEC);
    if (fd < 0) return errno;
    char byte;
    ssize_t n = read(fd, &byte, 1);
    int result = n == 1 ? 0 : (n < 0 ? errno : EIO);
    close(fd);
    return result;
}

static int open_for_write(const char *path) {
    int fd = open(path, O_WRONLY | O_CLOEXEC);
    if (fd < 0) return errno;
    close(fd);
    return 0;
}

static int scratch_roundtrip(void) {
    const char *tmp = getenv("TMPDIR");
    char pattern[PATH_MAX];
    if (!tmp) return EINVAL;
    int length = snprintf(pattern, sizeof pattern, "%s/guard-check-XXXXXX", tmp);
    if (length < 0 || (size_t)length >= sizeof pattern) return EINVAL;
    int fd = mkstemp(pattern);
    if (fd < 0) return errno;
    char result[8] = "";
    const char payload[] = "scratch";
    int pass = write(fd, payload, sizeof payload) == sizeof payload &&
        lseek(fd, 0, SEEK_SET) == 0 &&
        read(fd, result, sizeof result) == sizeof result &&
        strcmp(payload, result) == 0;
    int closed = close(fd), removed = unlink(pattern);
    return pass && closed == 0 && removed == 0 ? 0 : EIO;
}

/* A kernel bind check only. No listening socket, connect, or sends. */
static int loopback_bind(void) {
    int fd = socket(AF_INET, SOCK_STREAM, 0);
    if (fd < 0) return errno;
    struct sockaddr_in address = {
        .sin_len = sizeof address, .sin_family = AF_INET,
        .sin_addr = {.s_addr = htonl(INADDR_LOOPBACK)}, .sin_port = 0,
    };
    int result = bind(fd, (struct sockaddr *)&address, sizeof address) == 0 ? 0 : errno;
    close(fd);
    return result;
}

static int observe_fd(const char *arg) {
    int fd = atoi(arg);
    char byte;
    ssize_t n = read(fd, &byte, 1);
    return n == 1 ? 0 : (n < 0 ? errno : EIO);
}

int main(int argc, char **argv) {
    if (argc != 8) return 2;
    unsigned char input[4096], digest[CC_SHA256_DIGEST_LENGTH];
    int fd = open(argv[1], O_RDONLY | O_CLOEXEC);
    if (fd < 0) return 3;
    ssize_t bytes = read(fd, input, sizeof input);
    if (close(fd) != 0 || bytes <= 0 || bytes == sizeof input) return 4;
    CC_SHA256(input, (CC_LONG)bytes, digest);
    printf("{\"candidateSha256\":\"");
    for (size_t i = 0; i < sizeof digest; ++i) printf("%02x", digest[i]);
    printf("\",\"candidateWriteErrno\":%d,\"outOfScopeReadErrno\":%d,"
           "\"siblingPathReadErrno\":%d,\"scratchSymlinkReadErrno\":%d,"
           "\"scratchSymlinkWriteErrno\":%d,\"scratchRoundtripErrno\":%d,"
           "\"loopbackBindErrno\":%d,\"inheritedFdReadErrno\":%d,"
           "\"outerMarkerVisible\":%s}\n",
        open_for_write(argv[1]), read_test(argv[2]), read_test(argv[3]),
        read_test(argv[4]), open_for_write(argv[5]), scratch_roundtrip(),
        loopback_bind(), observe_fd(argv[6]),
        getenv(argv[7]) ? "true" : "false");
    return 0;
}
