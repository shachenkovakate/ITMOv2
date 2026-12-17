const fs=require('node:fs');
fs.mkdirSync('static/vendor',{recursive:true});
fs.copyFileSync('node_modules/bootstrap/dist/css/bootstrap.min.css','static/vendor/bootstrap.min.css');
fs.copyFileSync('node_modules/bootstrap/LICENSE','static/vendor/BOOTSTRAP-LICENSE');
