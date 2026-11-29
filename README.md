# Diary

Diary は、個人利用向けのセルフホスト型日記 Web アプリケーションです。

1 日 1 件の日記をプレーンテキストで記録し、自動保存します。過去の日記は Timeline で時系列に読み返せます。PC とスマートフォンに対応し、Tailscale 経由でのみ利用する構成を想定しています。

詳しい要件と開発方針は [仕様書](docs/specification.md) を参照してください。

## Dockerでの起動

```sh
docker compose up --build -d
```

起動後は、ホスト上の `http://127.0.0.1:3000` からアクセスできます。ポートはループバックアドレスにだけ公開されるため、LANからは直接接続できません。

SQLiteデータはDocker volumeの `diary-data` に保存されます。コンテナを作り直しても日記は残ります。

停止するには次のコマンドを実行します。

```sh
docker compose down
```

`docker compose down -v` は日記データを保存したvolumeも削除するため、通常は使用しません。
