%global name xrp
%global release 1
%global unmangled_version %{version}
%global __requires_exclude ^.*xrp/addons/mail/static/scripts/xrp-mailgate.py$

Summary: XRP Server
Name: %{name}
Version: %{version}
Release: %{release}
Source0: %{name}-%{unmangled_version}.tar.gz
License: LGPL-3
Group: Development/Libraries
BuildRoot: %{_tmppath}/%{name}-%{version}-%{release}-buildroot
Prefix: %{_prefix}
BuildArch: noarch
Vendor: FlectraHQ, Inc. <info@flectrahq.com>
Requires: sassc
BuildRequires: python3-devel
BuildRequires: pyproject-rpm-macros
Url: https://www.flectrahq.com

%description
XRP is a complete ERP and CRM. The main features are accounting (analytic
and financial), stock management, sales and purchases management, tasks
automation, marketing campaigns, help desk, POS, etc. Technical features include
a distributed server, an object database, a dynamic GUI,
customizable reports, and XML-RPC interfaces.

%generate_buildrequires
%pyproject_buildrequires

%prep
%autosetup

%build
%py3_build

%install
%py3_install

%post
#!/bin/sh

set -e

XRP_CONFIGURATION_DIR=/etc/xrp
XRP_CONFIGURATION_FILE=$XRP_CONFIGURATION_DIR/xrp.conf
XRP_DATA_DIR=/var/lib/xrp
XRP_GROUP="xrp"
XRP_LOG_DIR=/var/log/xrp
XRP_LOG_FILE=$XRP_LOG_DIR/xrp-server.log
XRP_USER="xrp"

if ! getent passwd | grep -q "^xrp:"; then
    groupadd $XRP_GROUP
    adduser --system --no-create-home $XRP_USER -g $XRP_GROUP
fi
# Register "$XRP_USER" as a postgres user with "Create DB" role attribute
su - postgres -c "createuser -d -R -S $XRP_USER" 2> /dev/null || true
# Configuration file
mkdir -p $XRP_CONFIGURATION_DIR
# can't copy debian config-file as addons_path is not the same
if [ ! -f $XRP_CONFIGURATION_FILE ]
then
    echo "[options]
; This is the password that allows database operations:
; admin_passwd = admin
db_host = False
db_port = False
db_user = $XRP_USER
db_password = False
addons_path = %{python3_sitelib}/xrp/addons
default_productivity_apps = True
" > $XRP_CONFIGURATION_FILE
    chown $XRP_USER:$XRP_GROUP $XRP_CONFIGURATION_FILE
    chmod 0640 $XRP_CONFIGURATION_FILE
fi
# Log
mkdir -p $XRP_LOG_DIR
chown $XRP_USER:$XRP_GROUP $XRP_LOG_DIR
chmod 0750 $XRP_LOG_DIR
# Data dir
mkdir -p $XRP_DATA_DIR
chown $XRP_USER:$XRP_GROUP $XRP_DATA_DIR

INIT_FILE=/lib/systemd/system/xrp.service
touch $INIT_FILE
chmod 0700 $INIT_FILE
cat << EOF > $INIT_FILE
[Unit]
Description=XRP Open Source ERP and CRM
After=network.target

[Service]
Type=simple
User=xrp
Group=xrp
ExecStart=/usr/bin/xrp --config $XRP_CONFIGURATION_FILE --logfile $XRP_LOG_FILE
KillMode=mixed

[Install]
WantedBy=multi-user.target
EOF


%files
%{_bindir}/xrp
%{python3_sitelib}/%{name}-*.egg-info
%{python3_sitelib}/%{name}
