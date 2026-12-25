//go:build windows

// ChatFix updates the ChatDesktop already on this computer, in its own place, when the app cannot do it by itself:
// versions up to 2.3.77 know only the address of a server that is gone. It never adds a second copy.
package main

import (
	"bufio"
	"crypto/sha256"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"time"

	"wails-desktop/internal/serveraddr"

	"golang.org/x/sys/windows"
)

func main() {
	fmt.Print("\n  ChatDesktop'ni yangilash\n  ------------------------\n\n")
	err := run()
	if err != nil {
		fmt.Printf("\n  [XATO] %v\n", err)
	}
	fmt.Print("\n  Yopish uchun Enter bosing... ")
	_, _ = bufio.NewReader(os.Stdin).ReadString('\n')
	if err != nil {
		os.Exit(1)
	}
}

func run() error {
	app, others, err := chooseApp(os.Args[1:])
	if err != nil {
		return err
	}
	fmt.Println("  Topildi:", app)

	if !canWrite(filepath.Dir(app)) {
		if windows.GetCurrentProcessToken().IsElevated() {
			return fmt.Errorf("bu papkaga yozib bo'lmadi: %s", filepath.Dir(app))
		}
		fmt.Println("  Bu papka uchun administrator ruxsati kerak, yangi oyna ochiladi.")
		return runElevated(app)
	}

	fresh := filepath.Join(filepath.Dir(app), "ChatDesktop_update.exe")
	defer os.Remove(fresh)
	if err := download(serveraddr.Current()+"/update/download", fresh); err != nil {
		return fmt.Errorf("yangi versiyani yuklab bo'lmadi, internetni tekshiring: %w", err)
	}

	if same(app, fresh) {
		fmt.Println("  Sizda allaqachon eng yangi versiya turibdi.")
	} else {
		if err := closeApp(app); err != nil {
			return err
		}
		if err := replace(app, fresh); err != nil {
			return err
		}
		fmt.Println("  [OK] ChatDesktop shu joyning o'zida yangilandi.")
	}
	// Through Explorer the app starts as the user, also when this program runs as administrator.
	_ = exec.Command("explorer.exe", app).Start()

	if len(others) > 0 {
		fmt.Println("\n  Kompyuterda boshqa nusxalar ham bor, ularga tegilmadi:")
		for _, other := range others {
			fmt.Println("   ", other)
		}
	}
	return nil
}

func chooseApp(args []string) (app string, others []string, err error) {
	// An exe dropped onto this program.
	if len(args) > 0 {
		path, err := filepath.Abs(args[0])
		if err != nil || !isFile(path) {
			return "", nil, fmt.Errorf("bunday fayl yo'q: %s", args[0])
		}
		if !isAppName(filepath.Base(path)) {
			return "", nil, fmt.Errorf("bu ChatDesktop emas: %s", path)
		}
		return path, nil, nil
	}
	found := findApps()
	if len(found) == 0 {
		return "", nil, errors.New("ChatDesktop topilmadi. Avval ChatDesktop'ni oching, keyin shu dasturni qayta ishga tushiring")
	}
	return found[0], found[1:], nil
}

func canWrite(dir string) bool {
	probe, err := os.CreateTemp(dir, "chatfix")
	if err != nil {
		return false
	}
	probe.Close()
	_ = os.Remove(probe.Name())
	return true
}

func runElevated(app string) error {
	self, err := os.Executable()
	if err != nil {
		return err
	}
	verb, _ := windows.UTF16PtrFromString("runas")
	file, _ := windows.UTF16PtrFromString(self)
	args, _ := windows.UTF16PtrFromString(`"` + app + `"`)
	if err := windows.ShellExecute(0, verb, file, args, nil, windows.SW_SHOWNORMAL); err != nil {
		return errors.New("administrator ruxsati berilmadi")
	}
	return nil
}

func download(url, to string) error {
	client := &http.Client{Timeout: 30 * time.Minute}
	resp, err := client.Get(url)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("HTTP %d", resp.StatusCode)
	}
	out, err := os.Create(to)
	if err != nil {
		return err
	}
	got, err := io.Copy(out, &progress{from: resp.Body, total: resp.ContentLength})
	fmt.Println()
	if closeErr := out.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return err
	}
	if resp.ContentLength > 0 && got != resp.ContentLength {
		return errors.New("fayl to'liq kelmadi")
	}
	if !isProgram(to) {
		return errors.New("serverdan kelgan fayl dastur emas")
	}
	return nil
}

type progress struct {
	from        io.Reader
	done, total int64
	shown       time.Time
}

func (p *progress) Read(b []byte) (int, error) {
	n, err := p.from.Read(b)
	p.done += int64(n)
	if p.total > 0 && (time.Since(p.shown) > 200*time.Millisecond || p.done == p.total) {
		p.shown = time.Now()
		fmt.Printf("\r  Yuklanmoqda: %3d%%  (%.1f MB)", p.done*100/p.total, float64(p.total)/(1<<20))
	}
	return n, err
}

// isProgram checks for the mark that every Windows program starts with, and for a sensible size.
func isProgram(path string) bool {
	file, err := os.Open(path)
	if err != nil {
		return false
	}
	defer file.Close()
	mark := make([]byte, 2)
	_, err = io.ReadFull(file, mark)
	info, statErr := file.Stat()
	return err == nil && statErr == nil && string(mark) == "MZ" && info.Size() > 1<<20
}

func same(a, b string) bool {
	x, errX := hash(a)
	y, errY := hash(b)
	return errX == nil && errY == nil && x == y
}

func hash(path string) (sum [sha256.Size]byte, err error) {
	file, err := os.Open(path)
	if err != nil {
		return sum, err
	}
	defer file.Close()
	h := sha256.New()
	_, err = io.Copy(h, file)
	copy(sum[:], h.Sum(nil))
	return sum, err
}

// replace puts fresh at app's path, so that shortcuts, autostart and ChatData beside it keep working.
// The old file comes back if that fails.
func replace(app, fresh string) error {
	old := filepath.Join(filepath.Dir(app), "ChatDesktop_old.exe")
	if err := os.Remove(old); err != nil && !errors.Is(err, fs.ErrNotExist) {
		return fmt.Errorf("eski qoldiq faylni o'chirib bo'lmadi: %w", err)
	}
	if err := retry(func() error { return os.Rename(app, old) }); err != nil {
		return fmt.Errorf("ChatDesktop band, uni yopib qayta urinib ko'ring: %w", err)
	}
	if err := retry(func() error { return os.Rename(fresh, app) }); err != nil {
		if back := os.Rename(old, app); back != nil {
			return fmt.Errorf("yangilab bo'lmadi, eski versiya shu yerda qoldi: %s: %w", old, err)
		}
		return fmt.Errorf("yangilab bo'lmadi, eski versiya joyida qoldi: %w", err)
	}
	_ = retry(func() error { return os.Remove(old) })
	return nil
}

// retry waits out an antivirus, or the app that is still closing.
func retry(do func() error) (err error) {
	for range 20 {
		if err = do(); err == nil || errors.Is(err, fs.ErrNotExist) {
			return err
		}
		time.Sleep(500 * time.Millisecond)
	}
	return err
}
