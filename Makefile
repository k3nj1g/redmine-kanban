.PHONY: up stop restart status logs rebuild

up:
	docker compose up -d

stop:
	docker compose stop

restart:
	docker compose restart

status:
	docker compose ps -a

logs:
	docker compose logs -f

rebuild:
	docker compose up -d --build
