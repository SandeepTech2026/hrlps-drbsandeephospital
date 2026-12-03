# Putting HRLPS live on a server

This folder runs the whole system on **one Linux server**: the database, the
API, the five role apps (reception, doctor, pharmacy, lab, admin), automatic
`https://` certificates and a nightly database backup.

It works the same on a free Oracle Cloud server and on a paid server. Do every
step in order. Lines in grey boxes are commands to type exactly.

## What you need first

1. **A domain name**, for example `yourhospital.in`. Buy it from any registrar.
2. **A Linux server** with Ubuntu 22.04 or 24.04, a public IP address, and
   4 GB of memory or more (building the screens needs memory).
   - Free: Oracle Cloud "Always Free", shape *VM.Standard.A1.Flex*, 2 OCPU,
     12 GB, home region Mumbai or Hyderabad.
   - Paid: any provider's small Ubuntu server in India.
3. The server's **IP address** and the **SSH key** (or password) you got when
   creating it. The login user is `ubuntu` on Oracle and on most providers.

The system will be reachable at these six addresses:

| Address | Used by |
| --- | --- |
| `https://reception.yourhospital.in` | Reception |
| `https://doctor.yourhospital.in` | Doctor |
| `https://pharmacy.yourhospital.in` | Pharmacy |
| `https://lab.yourhospital.in` | Laboratory |
| `https://admin.yourhospital.in` | Owner / Admin |
| `https://api.yourhospital.in` | The system itself (staff never open this) |

## Step 1 - Point the domain at the server

In your domain registrar's DNS settings add six **A records**, all with the
server's IP address as the value: `reception`, `doctor`, `pharmacy`, `lab`,
`admin`, `api`. (One wildcard record `*` also works.) Wait until this prints
your server's IP address on your own computer:

```
nslookup reception.yourhospital.in
```

## Step 2 - Open the web ports

The server must accept connections on ports **80** and **443**.

- **Oracle Cloud:** two places.
  1. Console: Networking > Virtual Cloud Networks > your network > Security
     Lists > Default > *Add Ingress Rules*: source `0.0.0.0/0`, TCP,
     destination port `80`. Add a second rule for `443`.
  2. On the server itself (Oracle's Ubuntu blocks these ports by default):
     ```
     sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
     sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
     sudo netfilter-persistent save
     ```
- **Other providers:** allow TCP 80 and 443 in the provider's firewall page.

## Step 3 - Install Docker on the server

Connect from your computer (PowerShell):

```
ssh -i C:\path\to\your-key.key ubuntu@YOUR_SERVER_IP
```

Then on the server:

```
curl -fsSL https://get.docker.com | sudo sh
```

## Step 4 - Copy the project to the server

On **your computer**, in PowerShell, inside the project folder (`hrlps`):

```
tar -czf ..\hrlps.tar.gz --exclude=node_modules --exclude=.next --exclude=.git --exclude=_backups --exclude=release --exclude=.env --exclude=.env.local .
scp -i C:\path\to\your-key.key ..\hrlps.tar.gz ubuntu@YOUR_SERVER_IP:~/
```

On the **server**:

```
mkdir -p ~/hrlps && tar -xzf ~/hrlps.tar.gz -C ~/hrlps
cd ~/hrlps/deploy
```

## Step 5 - Fill in the settings

```
cp .env.example .env
nano .env
```

Fill in every line. Generate the two secrets on the server with the commands
written inside the file. Save with Ctrl+O, Enter, then Ctrl+X.

Write `OWNER_PASSWORD` down somewhere safe. It is the owner's first password.

## Step 6 - Build and start

```
sudo docker compose build reception
sudo docker compose build
sudo docker compose up -d
```

The first command builds all five role apps and is the slow one (allow 15 to
30 minutes). The API brings the database up to date by itself each time it
starts.

Check that everything is running:

```
sudo docker compose ps
sudo docker compose logs api --tail 30
```

## Step 7 - Create the hospital and the owner account

Choose **one** of the two options.

**Option A - Start clean (recommended).** Creates the hospital from
`HOSPITAL_NAME` and the owner account `admin` with `OWNER_PASSWORD`. You then
enter medicines, lab tests, prices and staff in Owner / Admin.

```
sudo docker compose exec api node dist/seed.js
sudo docker compose exec api node dist/rbac/seed-rbac.js
```

**Option B - Copy your price lists and staff from your computer.** Copies the
hospital, branches, departments, staff accounts, suppliers, medicines (with
their current stock figures), lab tests, services and role permissions.
Patients, visits, bills and audit logs are not copied. Only use this if the
data on your computer is the real hospital data and not demo data.

1. On your computer, in `apps\api`:
   ```
   npm run catalog:export -- catalog.json
   scp -i C:\path\to\your-key.key catalog.json ubuntu@YOUR_SERVER_IP:~/hrlps/deploy/transfer/
   ```
2. On the server, in `~/hrlps/deploy` (choose a new owner password of 12 or
   more characters):
   ```
   sudo docker compose exec -e NEW_OWNER_PASSWORD='choose-a-long-password' api node dist/scripts/catalog-transfer.js import /data/catalog.json
   sudo docker compose exec api node dist/rbac/seed-rbac.js
   rm transfer/catalog.json
   ```
3. The import lists staff accounts that still have an easy-to-guess password.
   Reset those from Owner / Admin > Staff before anyone uses the system, and
   check every medicine's stock against a physical count.
4. Delete `catalog.json` from your computer too. It contains password hashes.

## Step 8 - Check it

Open `https://admin.yourhospital.in` and sign in as `admin`. The padlock in
the browser must be closed. Then open the other four addresses.

Before anyone prints anything, open **Settings** in Owner / Admin and enter the
hospital's name, address, phone and registration numbers. They are printed at
the top of every receipt, prescription and bill. Enter each doctor's medical
registration number under **Staff**.

If a page does not open: `sudo docker compose logs caddy --tail 50` (usually
the DNS records or the ports from steps 1 and 2).

## Step 9 - Build the desktop installer for the hospital

On your computer, put the real addresses in `desktop\hospital.config.json`
(see `desktop\hospital.config.production.example.json`), then in `desktop`:

```
npm install
npm run dist:production
```

Give `desktop\release\HRLPS-Setup-<version>.exe` to the hospital. Phones,
tablets and Macs simply open the same addresses in a browser.

## Backups - do not skip

- A backup of the database is written every night to `deploy/backups` on the
  server and kept for 14 days.
- **A backup on the same server is lost together with the server.** Copy the
  folder to your own computer at least weekly:
  ```
  scp -i C:\path\to\your-key.key -r ubuntu@YOUR_SERVER_IP:~/hrlps/deploy/backups C:\hrlps-backups
  ```
- Patient photos live in a separate Docker volume and are not in these files.
- Test a restore before going live. This replaces the live database with the
  backup, so only run it when you mean to:
  ```
  sudo docker compose stop api
  sudo docker compose exec -T db pg_restore -U hrlps -d hrlps --clean --if-exists < backups/hrlps_YYYY-MM-DD_HHMM.dump
  sudo docker compose start api
  ```

## Updating the system later

Repeat step 4 (copy the project; your `deploy/.env` on the server is kept),
then:

```
cd ~/hrlps/deploy
sudo docker compose build reception
sudo docker compose build
sudo docker compose up -d
sudo docker compose exec api node dist/rbac/seed-rbac.js
```

Staff see the new version the next time they open or reload a screen. The
desktop program does not need reinstalling.

## Everyday commands

| What | Command (in `~/hrlps/deploy`) |
| --- | --- |
| See what is running | `sudo docker compose ps` |
| See recent API messages | `sudo docker compose logs api --tail 100` |
| Restart everything | `sudo docker compose restart` |
| Stop everything | `sudo docker compose down` (data is kept) |

Never run `docker compose down -v` and never delete Docker volumes: that
erases the database and the patient photos.

## Notes

- The server clock for reports is India time (`TZ=Asia/Kolkata` for the API).
- Changing the domain later means changing `DOMAIN` in `.env` and running the
  build again, because the API address is built into the screens.
- The old `docker-compose.yml` in the project root and the `Dockerfile` files
  inside `apps/api` and `apps/admin-web` are from an earlier layout and are not
  used. Use only the files in this folder.
- `install-native.js` exists because `package-lock.json` was created on
  Windows and leaves out the Linux builds of two packages.
