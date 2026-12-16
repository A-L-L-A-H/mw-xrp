import warnings
import xrp.http


def application(environ, start_response):

    warnings.warn("The WSGI application entrypoint moved from "
                  "xrp.service.wsgi_server.application to xrp.http.root "
                  "in 15.3.",
                  DeprecationWarning, stacklevel=1)
    return xrp.http.root(environ, start_response)
