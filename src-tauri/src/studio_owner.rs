use hmac::{Hmac, Mac};
use sha2::Sha256;
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::time::{Duration, Instant};
use std::sync::Mutex;

type Proof = Hmac<Sha256>;
const TIMEOUT: Duration = Duration::from_millis(500);
const HEADER_LIMIT: usize = 4096;

pub(super) fn token() -> Result<String, String> {
    let mut bytes = [0u8; 32];
    getrandom::getrandom(&mut bytes).map_err(|_| "Studio could not obtain secure randomness.")?;
    Ok(bytes.iter().map(|b| format!("{b:02x}")).collect())
}

// Serialize starts and retain the owned process until explicit shutdown.
pub(super) fn start_if_needed<T>(
    lock: &Mutex<Option<T>>,
    ready: impl FnOnce(&T) -> bool,
    start: impl FnOnce() -> Result<T, String>,
) -> Result<String, String> {
    let mut state = lock.lock().map_err(|_| "Studio startup lock failed.")?;
    if state.as_ref().is_some_and(ready) {
        return Ok("ready".into());
    }
    state.take();
    *state = Some(start()?);
    Ok("ready".into())
}

pub(super) fn occupied(address: SocketAddr) -> bool {
    TcpStream::connect_timeout(&address, TIMEOUT).is_ok()
}

// A fresh challenge is public. The session secret never travels over HTTP.
// Read only a small, time-bounded response, and verify a single exact MAC.
pub(super) fn proves_ownership(address: SocketAddr, secret: &str) -> bool {
    verify(address, secret).unwrap_or(false)
}

fn verify(address: SocketAddr, secret: &str) -> Option<bool> {
    let challenge = token().ok()?;
    let mut stream = TcpStream::connect_timeout(&address, TIMEOUT).ok()?;
    stream.set_write_timeout(Some(TIMEOUT)).ok()?;
    write!(stream, "GET /api/studio/health?challenge={challenge} HTTP/1.1\r\nHost: {address}\r\nConnection: close\r\n\r\n").ok()?;
    let deadline = Instant::now() + TIMEOUT;
    let mut response = Vec::new();
    let mut buf = [0u8; 512];
    while response.len() < HEADER_LIMIT {
        stream.set_read_timeout(Some(deadline.checked_duration_since(Instant::now())?)).ok()?;
        let n = stream.read(&mut buf).ok()?;
        if n == 0 { return None; }
        response.extend_from_slice(&buf[..n]);
        if let Some(end) = response.windows(4).position(|w| w == b"\r\n\r\n") {
            if end > HEADER_LIMIT { return None; }
            let header = std::str::from_utf8(&response[..end]).ok()?;
            let mut lines = header.split("\r\n");
            if lines.next()?.split_whitespace().take(2).collect::<Vec<_>>() != ["HTTP/1.1", "204"] { return None; }
            let proofs: Vec<_> = lines.filter_map(|line| {
                let (name, value) = line.split_once(':')?;
                name.eq_ignore_ascii_case("x-intro-studio-proof").then(|| value.trim())
            }).collect();
            if proofs.len() != 1 || proofs[0].len() != 64 || !proofs[0].is_ascii() { return None; }
            let bytes: Option<Vec<u8>> = (0..64).step_by(2).map(|i| u8::from_str_radix(&proofs[0][i..i+2], 16).ok()).collect();
            let mut mac = Proof::new_from_slice(secret.as_bytes()).ok()?;
            mac.update(challenge.as_bytes());
            return Some(mac.verify_slice(&bytes?).is_ok());
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{BufRead, BufReader};
    use std::net::TcpListener;

    fn fixture(reply: impl FnOnce(&str) -> String + Send + 'static) -> SocketAddr {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap();
        std::thread::spawn(move || {
            let (mut connection, _) = listener.accept().unwrap();
            let mut text = String::new();
            let mut reader = BufReader::new(&mut connection);
            loop {
                let mut line = String::new();
                if reader.read_line(&mut line).unwrap() == 0 { break; }
                if line == "\r\n" { break; }
                text.push_str(&line);
            }
            let output = reply(&text);
            let _ = connection.write_all(output.as_bytes());
        });
        addr
    }
    fn challenge(request: &str) -> &str {
        request.split("challenge=").nth(1).unwrap().split_whitespace().next().unwrap()
    }
    fn signature(secret: &str, challenge: &str) -> String {
        let mut mac = Proof::new_from_slice(secret.as_bytes()).unwrap();
        mac.update(challenge.as_bytes());
        mac.finalize().into_bytes().iter().map(|b| format!("{b:02x}")).collect()
    }
    fn response(proof: &str) -> String {
        format!("HTTP/1.1 204 No Content\r\nx-intro-studio-proof: {proof}\r\n\r\n")
    }
    #[test]
    fn accepts_only_fresh_mac_from_owned_server() {
        let secret = token().unwrap();
        assert_ne!(secret, token().unwrap());
        let copy = secret.clone();
        let addr = fixture(move |request| {
            assert!(!request.contains(&copy));
            response(&signature(&copy, challenge(request)))
        });
        assert!(proves_ownership(addr, &secret));
        let addr = fixture(|request| response(challenge(request)));
        assert!(!proves_ownership(addr, &secret));
        let copy = secret.clone();
        let addr = fixture(move |_| response(&signature(&copy, &"0".repeat(64))));
        assert!(!proves_ownership(addr, &secret));
        let addr = fixture(|_| "HTTP/1.1 200 OK\r\n\r\n".to_string());
        assert!(!proves_ownership(addr, &secret));
        let addr = fixture(|_| "HTTP/1.1 302 Found\r\nLocation: http://localhost/\r\n\r\n".to_string());
        assert!(!proves_ownership(addr, &secret));
    }
    #[test]
    fn concurrent_starts_share_one_owned_process_and_failure_allows_retry() {
        use std::sync::atomic::{AtomicUsize, Ordering};
        let lock = Mutex::new(None);
        let launches = AtomicUsize::new(0);
        assert!(start_if_needed(&lock, |_| false, || Err::<usize,_>("fixture failure".into())).is_err());
        let request = || start_if_needed(&lock, |owner| *owner == 1, || {
            launches.fetch_add(1, Ordering::Relaxed);
            Ok(1)
        }).unwrap();
        std::thread::scope(|scope| {
            let first = scope.spawn(request);
            let second = scope.spawn(request);
            assert_eq!(first.join().unwrap(), "ready");
            assert_eq!(second.join().unwrap(), "ready");
        });
        assert_eq!(launches.load(Ordering::Relaxed), 1);
        assert_eq!(*lock.lock().unwrap(), Some(1));
    }

    #[test]
    fn arbitrary_listener_is_occupied_not_owned() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        assert!(occupied(listener.local_addr().unwrap()));
        let addr = fixture(|_| "x".repeat(HEADER_LIMIT + 1024));
        assert!(!proves_ownership(addr, &token().unwrap()));
    }
}
