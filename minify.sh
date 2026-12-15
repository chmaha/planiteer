#!/bin/sh

cleancss -o assets/css/todo-styles.min.css assets/css/todo-styles.css &&
uglifyjs assets/JS/todo-app.js --compress --mangle -o assets/JS/todo-app.min.js
