# Test CCU

A non-production [OpenCCU](https://github.com/OpenCCU/OpenCCU) in a container, to develop and test
against. It has no radio hardware: its devices are [CUxD](https://homematic-forum.de/forum/viewtopic.php?f=37&t=15298)
devices, and there are no HmIP or BidCos devices.

## Requirements

- Docker with Compose. Docker Desktop on Windows (WSL2) works; the kernel modules OpenCCU's
  documentation asks for are only needed with radio hardware.
- The CUxD archive for x86, `cuxd_<version>_ccux86.tar.gz`, downloaded from the CUxD thread linked
  above into `test-ccu/addons/`. That folder isn't committed. The setup is tested with CUxD 2.14.1.

## Setup

1. Copy `test-ccu/.env.example` to `test-ccu/.env`.
2. Start the CCU and wait until it's healthy:

   ```sh
   npm run ccu:up
   ```

3. Seed it:

   ```sh
   npm run ccu:seed
   ```

The seed can run again at any time: it only adds what is missing.

`test-ccu/.env` and the CUxD archive aren't committed, so keep them in the main checkout:
`.worktreeinclude` copies them from there into every worktree Claude Code creates.

## What you get

- The WebUI and the JSON-RPC API on `http://127.0.0.1:8080`, and on `https://127.0.0.1:8443` with
  a self-signed certificate, or one from a test CA (see "Certificate"). Nothing is reachable from
  other machines.
- The user `Admin` with the password from `.env`, and the WebUI's auto-login switched off.
- The WebUI's first-login dialogs answered: security level `HIGH` and system language `de`, which
  gives the CCU's own rooms, functions and system variables their German names.
- System variables, one of each type: `Test logic`, `Test value list`, `Test number`,
  `Test string` and `Test alarm`.
- The room `Test room` and the function `Test function`, each holding the channel `Test switch:1`.
- CUxD devices on the interface `CUxD`:

  | Name             | Address      | CUxD type                 |
  | ---------------- | ------------ | ------------------------- |
  | `Test timer`     | `CUX2800001` | (2800) System.Timer       |
  | `Test switch`    | `CUX2801001` | (2801) System.Exec switch |
  | `Test dimmer`    | `CUX2801002` | (2801) System.Exec dimmer |
  | `Test transform` | `CUX9000001` | (9000) Transform          |

## Certificate

The CCU's `https` uses the certificate it signed itself. To try a certificate a client can trust,
give it one from a test CA instead, and later its own back:

```sh
npm run ccu:cert         # a certificate for 127.0.0.1 from the test CA
npm run ccu:cert:remove  # the CCU's own self-signed certificate again
```

The first `ccu:cert` makes the test CA in `test-ccu/cert/out/`, which isn't committed; `ca.pem` is
the certificate a client has to trust. Both commands restart the CCU's web server, and do nothing
when the CCU already has the certificate asked for. The end-to-end tests run them themselves and
leave the self-signed certificate behind. "Run Extension" trusts the test CA through
`NODE_EXTRA_CA_CERTS`.

## Stopping and resetting

```sh
npm run ccu:down
```

stops the CCU and keeps its state in the volume `test-ccu_ccu-data`. To start from an empty CCU,
delete the volume too and seed again:

```sh
docker compose --file test-ccu/compose.yaml down --volumes
```

## Updating

The OpenCCU version is the image tag in `compose.yaml`. After changing it or the CUxD version,
reset the CCU and run the setup again to see that the seed still works: it uses requests the WebUI
and CUxD's admin page send, which are not a stable API.
